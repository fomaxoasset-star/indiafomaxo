<?php
// FOMAXO India Store System - API used by the staff app.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/razorpay.php';
require __DIR__ . '/lib/sales.php';
require __DIR__ . '/lib/schema.php';
require __DIR__ . '/lib/webimport.php';
require __DIR__ . '/lib/coupons.php';
require __DIR__ . '/lib/execs.php';

set_exception_handler(function ($e) {
    if ($e instanceof ApiError) {
        json_out(['error' => $e->getMessage()], $e->status);
    }
    error_log('FOMAXO POS India: ' . $e);
    $msg = cfg('debug') ? $e->getMessage() : 'Something went wrong on the server. Please try again.';
    json_out(['error' => $msg], 500);
});

if (cfg() === false) {
    fail('The app is not set up yet: config.php is missing.', 500);
}
migrate();

$action = $_GET['a'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$b = body();

function need_post()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail('Wrong request type.', 405);
    }
}

function web_skus()
{
    static $list = null;
    if ($list === null) {
        $list = json_decode((string) meta_get('web_skus', '[]'), true) ?: [];
    }
    return $list;
}

function stock_map()
{
    $map = [];
    foreach (q('SELECT product_id, store_id, stock FROM product_stock')->fetchAll() as $r) {
        $map[(int) $r['product_id']][(int) $r['store_id']] = (int) $r['stock'];
    }
    return $map;
}

/** $storeId 0 = total of all stores */
function product_out($p, $map = null, $storeId = 0)
{
    $map = $map === null ? stock_map() : $map;
    $mine = $map[(int) $p['id']] ?? [];
    return [
        'id' => (int) $p['id'],
        'name' => $p['name'],
        'variant' => $p['variant'],
        'sku' => $p['sku'],
        'category' => $p['category'],
        'price' => (int) $p['price'],
        'compare_at' => (int) ($p['compare_at'] ?? 0),
        'family' => (string) ($p['family'] ?? ''),
        'image' => (string) ($p['image'] ?? '') !== '' ? 'image.php?k=' . rawurlencode($p['image']) : '',
        'price_lock' => (int) ($p['price_lock'] ?? 0),
        'from_site' => in_array($p['sku'], web_skus(), true),
        'stock' => $storeId ? ($mine[$storeId] ?? 0) : (int) $p['stock'],
        'stocks' => (object) $mine,
        'low_at' => (int) $p['low_at'],
        'max_below_pct' => isset($p['max_below_bp']) && $p['max_below_bp'] !== null ? ((int) $p['max_below_bp']) / 100 : null,
        'active' => (int) $p['active'],
        'updated_at' => $p['updated_at'],
    ];
}

function date_range()
{
    $from = $_GET['from'] ?? date('Y-m-d');
    $to = $_GET['to'] ?? $from;
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
        fail('Wrong date.');
    }
    return [$from . ' 00:00:00', $to . ' 23:59:59'];
}

if (strpos($action, 'att_') === 0) {
    require __DIR__ . '/lib/attend.php';
    attend_api(substr($action, 4), $b);
}
if (strpos($action, 'x_') === 0) {
    require __DIR__ . '/lib/field.php';
    require __DIR__ . '/lib/extras.php';
    extras_api(substr($action, 2), $b);
}
if (strpos($action, 'f_') === 0) {
    require __DIR__ . '/lib/field.php';
    field_api(substr($action, 2), $b);
}

switch ($action) {

    // ---------------- Login ----------------
    case 'login':
        need_post();
        $ip = client_ip();
        $since = date('Y-m-d H:i:s', time() - 900);
        $tries = (int) q1('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND created_at > ?', [$ip, $since])['n'];
        if ($tries >= 10) {
            fail('Too many wrong passwords. Wait 15 minutes and try again.', 429);
        }
        $u = q1('SELECT * FROM users WHERE username = ?', [strtolower(trim($b['username'] ?? ''))]);
        if (!$u || !$u['active'] || !password_verify((string) ($b['password'] ?? ''), $u['pass_hash'])) {
            insert('login_attempts', ['ip' => $ip, 'created_at' => now()]);
            fail('Wrong username or password.', 401);
        }
        q('DELETE FROM login_attempts WHERE ip = ?', [$ip]);
        log_activity((int) $u['id'], 'login', 'Logged in', '', $u['store_id'] ?? null);
        q('DELETE FROM tokens WHERE expires_at < ?', [now()]);
        json_out([
            'token' => issue_token((int) $u['id']),
            'user' => ['id' => (int) $u['id'], 'name' => $u['name'], 'username' => $u['username'], 'role' => $u['role']],
        ]);

    case 'logout':
        need_post();
        $token = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
        if ($lu = current_user()) {
            log_activity($lu, 'logout', 'Logged out');
        }
        q('DELETE FROM tokens WHERE token_hash = ?', [hash('sha256', $token)]);
        json_out(['ok' => true]);

    case 'me':
        $u = require_user();
        $ux = q1('SELECT commission_bp, max_below_bp FROM users WHERE id = ?', [$u['id']]);
        $u['commission_pct'] = ((int) $ux['commission_bp']) / 100;
        $u['max_below_pct'] = $ux['max_below_bp'] === null ? null : ((int) $ux['max_below_bp']) / 100;
        json_out([
            'user' => $u,
            'settings' => [
                'store_name' => cfg('store_name'),
                'store_tagline' => cfg('store_tagline'),
                'store_address' => cfg('store_address'),
                'store_phone' => cfg('store_phone'),
                'store_gstin' => cfg('store_gstin'),
                'store_upi' => cfg('store_upi', ''),
                'store_upi_name' => (string) cfg('store_upi_name', ''),
                'receipt_footer' => cfg('receipt_footer'),
                'currency' => cfg('currency', 'INR'),
                'vat_rate' => vat_rate(),
                'prices_include_vat' => (bool) cfg('prices_include_vat', true),
                'default_low_stock' => (int) cfg('default_low_stock', 5),
                'staff_max_discount' => (float) cfg('staff_max_discount', 10),
                'razorpay' => rzp_enabled(),
                'razorpay_mode' => rzp_mode() === 'demo' ? 'demo' : (rzp_test_keys() ? 'test' : 'live'),
                'tiers' => cfg('tiers', []),
                'base_url' => cfg('base_url'),
            ],
            'stores' => stores_list($u['role'] !== 'manager'),
            'execs' => execs_list(),
        ]);

    case 'change_password':
        need_post();
        $u = require_user();
        $row = q1('SELECT pass_hash FROM users WHERE id = ?', [$u['id']]);
        if (!password_verify((string) ($b['current'] ?? ''), $row['pass_hash'])) {
            fail('Current password is wrong.');
        }
        $new = (string) ($b['new'] ?? '');
        if (strlen($new) < 8) {
            fail('New password needs at least 8 characters.');
        }
        q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        log_activity($u, 'password', 'Changed own password');
        json_out(['ok' => true]);

    // ---------------- Products & stock ----------------
    case 'products':
        $u = require_user();
        auto_sync_web_soon();
        $scope = $_GET['store'] ?? '';
        $storeId = ($scope === 'all' && $u['role'] === 'manager') ? 0 : resolve_store($u, $scope);
        $map = stock_map();
        $rows = q('SELECT * FROM products ORDER BY category, name, variant')->fetchAll();
        // Units sold in the last 30 days (for "Best sellers" sorting on Sell)
        $sold = [];
        foreach (q("SELECT i.product_id, SUM(i.qty) AS n FROM sale_items i JOIN sales s ON s.id = i.sale_id
                    WHERE s.status = 'paid' AND s.created_at >= ? GROUP BY i.product_id", [date('Y-m-d H:i:s', time() - 30 * 86400)])->fetchAll() as $r) {
            $sold[(int) $r['product_id']] = (int) $r['n'];
        }
        json_out(['products' => array_map(function ($p) use ($map, $storeId, $sold) {
            $o = product_out($p, $map, $storeId);
            $o['sold30'] = $sold[(int) $p['id']] ?? 0;
            return $o;
        }, $rows), 'store_id' => $storeId, 'time' => now()]);

    case 'product_save':
        need_post();
        $u = require_manager();
        $name = trim(mb_substr((string) ($b['name'] ?? ''), 0, 120));
        if ($name === '') {
            fail('Product name is needed.');
        }
        $price = to_fils($b['price'] ?? 0);
        if ($price < 0) {
            fail('Price cannot be negative.');
        }
        $compare = to_fils($b['compare_at'] ?? 0);
        if ($compare && $compare <= $price) {
            fail('The original price must be higher than the exclusive price (or leave it empty).');
        }
        $data = [
            'name' => $name,
            'variant' => trim(mb_substr((string) ($b['variant'] ?? ''), 0, 60)),
            'sku' => trim(mb_substr((string) ($b['sku'] ?? ''), 0, 64)),
            'category' => trim(mb_substr((string) ($b['category'] ?? ''), 0, 60)),
            'price' => $price,
            'compare_at' => max(0, $compare),
            'family' => trim(mb_substr((string) ($b['family'] ?? ''), 0, 80)),
            'price_lock' => empty($b['price_lock']) ? 0 : 1,
            'low_at' => max(0, (int) ($b['low_at'] ?? cfg('default_low_stock', 5))),
            'active' => empty($b['active']) ? 0 : 1,
            'updated_at' => now(),
        ];
        $id = (int) ($b['id'] ?? 0);
        if ($id) {
            if (!q1('SELECT id FROM products WHERE id = ?', [$id])) {
                fail('Product not found.', 404);
            }
            $sets = implode(', ', array_map(function ($k) {
                return "$k = ?";
            }, array_keys($data)));
            q("UPDATE products SET $sets WHERE id = ?", array_merge(array_values($data), [$id]));
        } else {
            $data['stock'] = 0;
            $data['created_at'] = now();
            $id = insert('products', $data);
            $start = (int) ($b['stock'] ?? 0);
            if ($start !== 0) {
                move_stock($id, resolve_store($u, $b['store_id'] ?? 0), $u['id'], $start, 'opening', 'Opening stock');
            }
        }
        log_activity($u, 'product', ($b['id'] ?? 0 ? 'Edited ' : 'Added ') . trim($name . ' ' . $data['variant']) . ' - ' . inr($price) . ($data['active'] ? '' : ' (off sale)'));
        json_out(['product' => product_out(q1('SELECT * FROM products WHERE id = ?', [$id]))]);

    case 'stock_adjust':
        need_post();
        $u = require_manager();
        $id = (int) ($b['product_id'] ?? 0);
        $p = q1('SELECT * FROM products WHERE id = ?', [$id]);
        if (!$p) {
            fail('Product not found.', 404);
        }
        $storeId = resolve_store($u, $b['store_id'] ?? 0);
        $reason = $b['reason'] ?? 'restock';
        if (!in_array($reason, ['restock', 'count', 'damaged', 'tester', 'return', 'other'], true)) {
            $reason = 'other';
        }
        if ($reason === 'count') {
            // Stock count: set the exact number found on the shelf.
            $counted = (int) ($b['counted'] ?? -1);
            if ($counted < 0) {
                fail('Enter the number you counted.');
            }
            $change = $counted - store_stock($id, $storeId);
        } else {
            $change = (int) ($b['change'] ?? 0);
        }
        if ($change !== 0) {
            move_stock($id, $storeId, $u['id'], $change, $reason, $b['note'] ?? '');
            $rl = ['restock' => 'Received stock', 'count' => 'Stock count', 'damaged' => 'Damaged', 'tester' => 'Tester', 'return' => 'Customer return', 'other' => 'Stock correction'][$reason];
            log_activity($u, 'stock', $rl . ': ' . trim($p['name'] . ' ' . $p['variant']) . ' ' . ($change > 0 ? '+' : '') . $change, '', $storeId);
        }
        json_out(['product' => product_out(q1('SELECT * FROM products WHERE id = ?', [$id]), null, $storeId)]);

    case 'import_web':
        // Copy products, sizes and prices from the fomaxo.in website. Stock counts stay as they are.
        need_post();
        $u = require_manager();
        $r = import_web_products();
        log_activity($u, 'product', 'Synced products with the website: ' . $r['added'] . ' added, ' . $r['updated'] . ' prices checked');
        json_out($r);

    case 'stock_bulk':
        // Enter many stock numbers at once for one store.
        // mode 'set' = the number on the shelf, mode 'add' = how many arrived.
        need_post();
        $u = require_manager();
        $storeId = resolve_store($u, $b['store_id'] ?? 0);
        $mode = ($b['mode'] ?? 'set') === 'add' ? 'add' : 'set';
        $items = is_array($b['items'] ?? null) ? $b['items'] : [];
        $changed = 0;
        $pdo = db();
        $pdo->beginTransaction();
        try {
            foreach ($items as $it) {
                $pid = (int) ($it['product_id'] ?? 0);
                if ($pid <= 0 || !isset($it['qty']) || $it['qty'] === '' || !q1('SELECT id FROM products WHERE id = ?', [$pid])) {
                    continue;
                }
                $n = (int) $it['qty'];
                if ($mode === 'set' && $n < 0) {
                    continue;
                }
                $change = $mode === 'set' ? $n - store_stock($pid, $storeId) : $n;
                if ($change !== 0) {
                    move_stock($pid, $storeId, $u['id'], $change, $mode === 'set' ? 'count' : 'restock', $b['note'] ?? '');
                    $changed++;
                }
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        $sn = q1('SELECT name FROM stores WHERE id = ?', [$storeId])['name'] ?? '';
        log_activity($u, 'stock', ($mode === 'set' ? 'Stock count' : 'Received stock') . ' for ' . $changed . ' products at ' . $sn, '', $storeId);
        json_out(['changed' => $changed]);

    case 'stock_transfer':
        // Move stock from one store to another.
        need_post();
        $u = require_manager();
        $id = (int) ($b['product_id'] ?? 0);
        $from = (int) ($b['from'] ?? 0);
        $to = (int) ($b['to'] ?? 0);
        $qty = (int) ($b['qty'] ?? 0);
        $p = q1('SELECT * FROM products WHERE id = ?', [$id]);
        $sf = q1('SELECT * FROM stores WHERE id = ?', [$from]);
        $stt = q1('SELECT * FROM stores WHERE id = ?', [$to]);
        if (!$p || !$sf || !$stt) {
            fail('Product or store not found.', 404);
        }
        if ($from === $to) {
            fail('Choose two different stores.');
        }
        if ($qty <= 0) {
            fail('Enter how many to move.');
        }
        $have = store_stock($id, $from);
        if ($have < $qty) {
            fail($sf['name'] . ' only has ' . max(0, $have) . ' of this product.');
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            move_stock($id, $from, $u['id'], -$qty, 'transfer', 'To ' . $stt['name'] . ($b['note'] ?? '' ? ' - ' . $b['note'] : ''));
            move_stock($id, $to, $u['id'], $qty, 'transfer', 'From ' . $sf['name'] . ($b['note'] ?? '' ? ' - ' . $b['note'] : ''));
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        log_activity($u, 'transfer', 'Moved ' . $qty . ' x ' . trim($p['name'] . ' ' . $p['variant']) . ' from ' . $sf['name'] . ' to ' . $stt['name'], '', $from);
        json_out(['product' => product_out(q1('SELECT * FROM products WHERE id = ?', [$id]))]);

    case 'stock_moves':
        require_user();
        $id = (int) ($_GET['product_id'] ?? 0);
        $rows = q(
            'SELECT m.qty_change, m.stock_after, m.reason, m.note, m.created_at, u.name AS staff, s.receipt_no, st.name AS store_name
             FROM stock_moves m JOIN users u ON u.id = m.user_id LEFT JOIN sales s ON s.id = m.sale_id
             LEFT JOIN stores st ON st.id = m.store_id
             WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 150',
            [$id]
        )->fetchAll();
        json_out(['moves' => $rows]);

    // ---------------- Customers ----------------
    case 'customer':
        require_user();
        $phone = normalize_phone($_GET['phone'] ?? '');
        $email = clean_email($_GET['email'] ?? '');
        $c = strlen(preg_replace('/\D/', '', $phone)) >= 7 ? q1('SELECT * FROM customers WHERE phone = ?', [$phone]) : null;
        if (!$c && $email !== '') {
            $c = q1('SELECT * FROM customers WHERE email = ? ORDER BY id LIMIT 1', [$email]);
        }
        require_once __DIR__ . '/lib/website.php';
        $web = cfg('website_customers', true) ? web_customer($phone, $email) : null;
        $webCom = cfg('website_customers', true) ? web_com_customer($phone, $email) : null;
        if (!$c) {
            $ws = $web ? (int) $web['year_spend'] : 0;
            json_out(['customer' => null, 'phone' => $phone, 'web' => $web, 'web_com' => $webCom,
                'tier' => $web ? tier_for($ws) : null, 'next_tier' => $web ? next_tier($ws) : null, 'year_spend' => $ws]);
        }
        $spend = customer_year_spend($c['id']);
        $cPrices = [];
        foreach (q('SELECT product_id, price FROM client_prices WHERE customer_id = ?', [$c['id']])->fetchAll() as $r) {
            $cPrices[(int) $r['product_id']] = (int) $r['price'];
        }
        $cExec = !empty($c['exec_id']) ? q1('SELECT id, name FROM users WHERE id = ?', [$c['exec_id']]) : null;
        $storeVisits = (int) q1("SELECT COUNT(*) AS n FROM sales WHERE customer_id = ? AND status = 'paid'", [$c['id']])['n'];
        json_out(['web' => $web, 'web_com' => $webCom, 'customer' => [
            'visits' => $storeVisits,
            'id' => (int) $c['id'],
            'phone' => strpos($c['phone'], 'e:') === 0 ? '' : $c['phone'],
            'name' => $c['name'],
            'email' => (string) ($c['email'] ?? ''),
            'year_spend' => $spend,
            'tier' => tier_for($spend),
            'next_tier' => next_tier($spend),
            'prices' => (object) $cPrices,
            'area' => (string) ($c['area'] ?? ''),
            'exec_id' => $cExec ? (int) $cExec['id'] : null,
            'exec_name' => $cExec ? $cExec['name'] : '',
        ]]);

    // ---------------- Selling ----------------
    case 'sale':
        // Cash, UPI to the store's own UPI ID (PhonePe, Google Pay, Paytm - confirmed by staff) or card-machine sale.
        // Also used to upload sales made offline.
        need_post();
        $u = require_user();
        $m = $b['method'] ?? 'cash';
        if (!in_array($m, ['cash', 'upi', 'card'], true)) {
            fail('Unknown payment method.');
        }
        $id = create_sale($u, $b, $m);
        json_out(['sale' => load_sale('id', $id)]);

    case 'coupon_check':
        // Is this code valid right now? (The sale checks it again when paid.)
        need_post();
        require_user();
        $u = current_user();
        $c = coupon_lookup($b['code'] ?? '', normalize_phone($b['phone'] ?? ''), resolve_store($u, $b['store_id'] ?? 0));
        if ($c['kind'] === 'free' && !$c['free']['product_id']) {
            fail('This coupon gives a free product that is not in the store system yet.');
        }
        json_out(['coupon' => $c]);

    case 'coupons':
        require_manager();
        $rows = q('SELECT c.*, p.name AS free_name, p.variant AS free_variant, st.name AS store_name FROM coupons c
                   LEFT JOIN products p ON p.id = c.free_product_id LEFT JOIN stores st ON st.id = c.store_id ORDER BY c.active DESC, c.created_at DESC')->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $out[] = ['id' => (int) $r['id'], 'code' => $r['code'], 'kind' => $r['kind'], 'amount' => (int) $r['amount'], 'min_order' => (int) $r['min_order'],
                'free_product_id' => $r['free_product_id'] === null ? null : (int) $r['free_product_id'], 'ends' => $r['ends'] ? substr($r['ends'], 0, 10) : '',
                'max_uses' => $r['max_uses'] === null ? null : (int) $r['max_uses'], 'store_id' => $r['store_id'] === null ? null : (int) $r['store_id'],
                'store_name' => $r['store_name'], 'active' => (int) $r['active'], 'note' => $r['note'], 'label' => store_coupon_label($r), 'uses' => coupon_uses($r['code'])];
        }
        json_out(['coupons' => $out, 'web' => (bool) meta_get('set_web_coupons')]);

    case 'coupon_save':
        need_post();
        $u = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $code = coupon_norm($b['code'] ?? '');
        if (strlen($code) < 3) {
            fail('Code needs at least 3 letters or numbers (no spaces).');
        }
        if (q1('SELECT id FROM coupons WHERE code = ? AND id <> ?', [$code, $id])) {
            fail('That code already exists.');
        }
        $kind = in_array($b['kind'] ?? '', ['pct', 'aed', 'free'], true) ? $b['kind'] : 'pct';
        $amount = $kind === 'pct' ? (int) round(((float) ($b['amount'] ?? 0)) * 100) : to_fils($b['amount'] ?? 0);
        if ($kind === 'pct' && ($amount <= 0 || $amount > 10000)) {
            fail('Percent must be between 1 and 100.');
        }
        if ($kind === 'aed' && $amount <= 0) {
            fail('Enter the ₹ amount off.');
        }
        $freeId = $kind === 'free' ? (int) ($b['free_product_id'] ?? 0) : null;
        if ($kind === 'free' && !q1('SELECT id FROM products WHERE id = ?', [$freeId])) {
            fail('Choose the free product.');
        }
        $ends = trim((string) ($b['ends'] ?? ''));
        if ($ends !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $ends)) {
            fail('Wrong end date.');
        }
        $data = [
            'code' => $code, 'kind' => $kind, 'amount' => $kind === 'free' ? 0 : $amount, 'min_order' => max(0, to_fils($b['min_order'] ?? 0)),
            'free_product_id' => $freeId, 'ends' => $ends !== '' ? $ends . ' 23:59:59' : null,
            'max_uses' => isset($b['max_uses']) && $b['max_uses'] !== '' ? max(1, (int) $b['max_uses']) : null,
            'store_id' => !empty($b['store_id']) ? (int) $b['store_id'] : null, 'active' => empty($b['active']) ? 0 : 1,
            'note' => mb_substr(trim((string) ($b['note'] ?? '')), 0, 120),
        ];
        if ($id) {
            $sets = implode(', ', array_map(function ($k) { return "$k = ?"; }, array_keys($data)));
            q("UPDATE coupons SET $sets WHERE id = ?", array_merge(array_values($data), [$id]));
        } else {
            $data['created_at'] = now();
            $id = insert('coupons', $data);
        }
        log_activity($u, 'coupon', ($b['id'] ?? 0 ? 'Updated' : 'Created') . ' coupon ' . $code . ' (' . store_coupon_label($data) . ')' . ($data['active'] ? '' : ', switched off'));
        json_out(['ok' => true, 'id' => $id]);

    case 'rzp_start':
        need_post();
        $u = require_user();
        if (!rzp_enabled()) {
            fail('Razorpay is not set up yet. A manager can add the keys under menu → Settings.');
        }
        $id = create_sale($u, $b, 'razorpay');
        log_activity($u, 'razorpay', ($b['as'] ?? '') === 'card' ? 'Showed Razorpay card payment' : 'Showed Razorpay UPI QR', q1('SELECT receipt_no FROM sales WHERE id = ?', [$id])['receipt_no'], resolve_store($u, $b['store_id'] ?? 0));
        $sale = q1('SELECT * FROM sales WHERE id = ?', [$id]);
        if ($sale['status'] !== 'pending') {
            json_out(['sale' => load_sale('id', $id)]);
        }
        try {
            $z = rzp_create(
                (int) $sale['total'],
                'POS-' . $id, // no receipt number yet: it comes when the money is received
                cfg('store_name', 'FOMAXO') . ' sale ' . $id,
                cfg('base_url') . '/receipt.php?t=' . $sale['receipt_token'],
                ($b['as'] ?? '') === 'card' ? 'card' : 'upi'
            );
        } catch (Throwable $e) {
            q("UPDATE sales SET status = 'failed' WHERE id = ?", [$id]);
            throw $e;
        }
        q('UPDATE sales SET gateway_id = ? WHERE id = ?', [$z['id'], $id]);
        json_out(['sale' => load_sale('id', $id), 'qr' => $z['qr'], 'qr_image' => $z['image'] ?? '', 'pay_url' => $z['link'], 'kind' => $z['kind']]);

    case 'rzp_check':
        $u = require_user();
        $sale = q1('SELECT * FROM sales WHERE id = ?', [(int) ($_GET['id'] ?? 0)]);
        if (!$sale) {
            fail('Sale not found.', 404);
        }
        $status = refresh_gateway_sale($sale, $u['id']);
        json_out(['status' => $status, 'sale' => $status === 'paid' ? load_sale('id', $sale['id']) : null]);

    case 'rzp_cancel':
        need_post();
        $u = require_user();
        $sale = q1('SELECT * FROM sales WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$sale || ($u['role'] !== 'manager' && (int) $sale['user_id'] !== (int) $u['id'])) {
            fail('Sale not found.', 404);
        }
        // Last check, in case the customer paid a second ago.
        $status = refresh_gateway_sale($sale, $u['id']);
        if ($status === 'paid') {
            json_out(['status' => 'paid', 'sale' => load_sale('id', $sale['id'])]);
        }
        if ($sale['gateway_id']) {
            rzp_close($sale['gateway_id']);
        }
        $reason = trim(mb_substr((string) ($b['reason'] ?? ''), 0, 200));
        $st = q("UPDATE sales SET status = 'cancelled', note = ? WHERE id = ? AND status = 'pending'", [$reason !== '' ? 'CANCELLED: ' . $reason : $sale['note'], $sale['id']]);
        if ($st->rowCount() === 1) {
            log_activity($u, 'cancel', 'Cancelled a sale of ' . inr((int) $sale['total']) . ' before payment' . ($reason !== '' ? ': ' . $reason : ''), 'NOT PAID', (int) $sale['store_id']);
        }
        json_out(['status' => 'cancelled']);

    case 'rzp_received':
        // Staff press Payment received on the card QR once the customer has paid.
        need_post();
        $u = require_user();
        $sale = q1('SELECT * FROM sales WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$sale || ($u['role'] !== 'manager' && (int) $sale['user_id'] !== (int) $u['id'])) {
            fail('Sale not found.', 404);
        }
        $status = refresh_gateway_sale($sale, $u['id']);
        if ($status === 'paid') {
            json_out(['sale' => load_sale('id', $sale['id'])]);
        }
        if ($status !== 'pending') {
            fail('This sale cannot take payment (it is ' . $status . '). Use Take payment again in Sales.');
        }
        if ($sale['gateway_id']) {
            rzp_close($sale['gateway_id']); // the QR stops taking money, so the customer cannot pay twice
        }
        mark_paid((int) $sale['id'], $u['id']);
        log_activity($u, 'razorpay', 'Marked a card payment of ' . inr((int) $sale['total']) . ' received', q1('SELECT receipt_no FROM sales WHERE id = ?', [$sale['id']])['receipt_no'], (int) $sale['store_id']);
        json_out(['sale' => load_sale('id', $sale['id'])]);

    case 'sale_repay':
        // Take payment again for a sale that is waiting, cancelled or failed: a new Razorpay QR, or cash / UPI / card.
        // It keeps the same items and total, and gets its receipt number only once paid.
        need_post();
        $u = require_user();
        $sale = q1('SELECT * FROM sales WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$sale || ($u['role'] !== 'manager' && (int) $sale['user_id'] !== (int) $u['id'])) {
            fail('Sale not found.', 404);
        }
        $method = (string) ($b['method'] ?? '');
        if (!in_array($method, ['razorpay', 'cash', 'upi'], true)) {
            fail('Choose how the customer pays.');
        }
        if (refresh_gateway_sale($sale, $u['id']) === 'paid' || $sale['status'] === 'paid') {
            json_out(['sale' => load_sale('id', $sale['id']), 'already' => true]);
        }
        if (!in_array($sale['status'], ['pending', 'cancelled', 'failed'], true)) {
            fail('This sale cannot take payment (it is ' . $sale['status'] . ').');
        }
        foreach (q('SELECT product_id, name, variant, SUM(qty) AS qty FROM sale_items WHERE sale_id = ? AND product_id > 0 GROUP BY product_id, name, variant', [$sale['id']])->fetchAll() as $it) {
            if (store_stock((int) $it['product_id'], (int) $sale['store_id']) < (int) $it['qty']) {
                fail(trim($it['name'] . ' ' . $it['variant']) . ' is out of stock now, so this sale cannot be completed. Make a new sale instead.');
            }
        }
        if ($sale['gateway_id']) {
            rzp_close($sale['gateway_id']); // the old QR stops taking money
        }
        $keepNote = strpos((string) $sale['note'], 'CANCELLED: ') === 0 ? '' : (string) $sale['note']; // the cancel reason no longer applies
        if ($method === 'razorpay') {
            if (!rzp_enabled()) {
                fail('Razorpay is not set up yet. A manager can add the keys under menu → Settings.');
            }
            if ((int) $sale['total'] < 100) {
                fail('Razorpay needs at least ₹1. Take cash for this sale.');
            }
            q("UPDATE sales SET status = 'pending', method = 'razorpay', gateway_id = NULL, cash_given = NULL, change_due = NULL, note = ? WHERE id = ?", [$keepNote, $sale['id']]);
            try {
                $z = rzp_create((int) $sale['total'], 'POS-' . $sale['id'], cfg('store_name', 'FOMAXO') . ' sale ' . $sale['id'], cfg('base_url') . '/receipt.php?t=' . $sale['receipt_token'], ($b['as'] ?? '') === 'card' ? 'card' : 'upi');
            } catch (Throwable $e) {
                q("UPDATE sales SET status = 'failed' WHERE id = ?", [$sale['id']]);
                throw $e;
            }
            q('UPDATE sales SET gateway_id = ? WHERE id = ?', [$z['id'], $sale['id']]);
            log_activity($u, 'razorpay', 'Showed Razorpay UPI QR again for a sale that was ' . $sale['status'], 'NOT PAID', (int) $sale['store_id']);
            json_out(['sale' => load_sale('id', $sale['id']), 'qr' => $z['qr'], 'qr_image' => $z['image'] ?? '', 'pay_url' => $z['link'], 'kind' => $z['kind']]);
        }
        $cashGiven = $method === 'cash' ? (int) $sale['total'] : null;
        if ($method === 'cash' && isset($b['cash_given']) && $b['cash_given'] !== '') {
            $cashGiven = to_fils($b['cash_given']);
            if ($cashGiven < (int) $sale['total']) {
                fail('Cash received is less than the total.');
            }
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            q("UPDATE sales SET status = 'pending', method = ?, gateway_id = NULL, cash_given = ?, change_due = ?, payment_ref = ?, note = ? WHERE id = ?", [
                $method, $cashGiven, $cashGiven === null ? null : $cashGiven - (int) $sale['total'],
                mb_substr(trim((string) ($b['payment_ref'] ?? '')), 0, 64), $keepNote, $sale['id'],
            ]);
            mark_paid((int) $sale['id'], $u['id']);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        json_out(['sale' => load_sale('id', $sale['id'])]);

    // ---------------- Sales history ----------------
    case 'sales':
        $u = require_user();
        [$from, $to] = date_range();
        $params = [$from, $to];
        $where = 's.created_at BETWEEN ? AND ?';
        if ($u['role'] === 'sales') {
            $where .= ' AND (s.user_id = ? OR s.exec_id = ?)';
            $params[] = $u['id'];
            $params[] = $u['id'];
        } elseif ($u['role'] !== 'manager') {
            $where .= ' AND s.user_id = ?';
            $params[] = $u['id'];
        } elseif (!empty($_GET['store']) && $_GET['store'] !== 'all') {
            $where .= ' AND s.store_id = ?';
            $params[] = (int) $_GET['store'];
        }
        $rows = q(
            "SELECT s.id, s.receipt_no, s.total, s.method, s.status, s.offline, s.created_at, s.note, s.commission, s.user_id, s.exec_id, u.name AS staff_name, ex.name AS exec_name,
                    (SELECT COUNT(*) FROM sale_items di WHERE di.sale_id = s.id AND di.list_price IS NOT NULL) AS deals,
                    c.name AS customer_name, c.phone AS customer_phone, st.name AS store_name,
                    (SELECT SUM(qty) FROM sale_items i WHERE i.sale_id = s.id) AS items
             FROM sales s JOIN users u ON u.id = s.user_id LEFT JOIN users ex ON ex.id = s.exec_id LEFT JOIN customers c ON c.id = s.customer_id
             LEFT JOIN stores st ON st.id = s.store_id
             WHERE $where ORDER BY s.created_at DESC, s.id DESC LIMIT 500",
            $params
        )->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['total'] = (int) $r['total'];
            $r['items'] = (int) $r['items'];
            $r['offline'] = (int) $r['offline'];
            $r['commission'] = (int) $r['commission'];
            $r['deals'] = (int) $r['deals'];
            $r['user_id'] = (int) $r['user_id'];
            $r['exec_id'] = $r['exec_id'] === null ? null : (int) $r['exec_id'];
        }
        json_out(['sales' => $rows]);

    case 'sale_get':
        $u = require_user();
        $s = load_sale('id', (int) ($_GET['id'] ?? 0));
        if (!$s || ($u['role'] !== 'manager' && $s['user_id'] !== $u['id'] && $s['exec_id'] !== $u['id'])) {
            fail('Sale not found.', 404);
        }
        json_out(['sale' => $s]);

    case 'sale_delete':
        // Managers only. Removes a sale that was never paid (cancelled or failed): it has no receipt number and
        // never took stock, so numbering keeps no gaps. Paid sales are voided instead, never deleted.
        need_post();
        $u = require_manager();
        $s = q1('SELECT * FROM sales WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$s) {
            fail('Sale not found.', 404);
        }
        if (!in_array($s['status'], ['cancelled', 'failed'], true)) {
            fail($s['status'] === 'pending' ? 'Cancel this sale first, then delete it.' : 'A paid sale keeps its receipt number. Use Void sale instead.');
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            q('DELETE FROM sale_items WHERE sale_id = ?', [$s['id']]);
            q("DELETE FROM sales WHERE id = ? AND status IN ('cancelled', 'failed')", [$s['id']]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        log_activity($u, 'delete', 'Deleted an unpaid sale of ' . inr((int) $s['total']) . ' (' . $s['status'] . ($s['note'] ? ', ' . $s['note'] : '') . ')', 'NOT PAID', (int) $s['store_id']);
        json_out(['ok' => true]);

    case 'void_sale':
        need_post();
        $u = require_manager();
        $s = q1('SELECT * FROM sales WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$s || $s['status'] !== 'paid') {
            fail('Only paid sales can be voided.');
        }
        $reason = trim(mb_substr((string) ($b['reason'] ?? ''), 0, 200));
        if ($reason === '') {
            fail('Please give a reason.');
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $st = q("UPDATE sales SET status = 'void', note = ? WHERE id = ? AND status = 'paid'", ['VOID: ' . $reason, $s['id']]);
            if ($st->rowCount() === 1 && !empty($b['restock'])) {
                foreach (q('SELECT product_id, qty FROM sale_items WHERE sale_id = ? AND product_id > 0', [$s['id']])->fetchAll() as $it) {
                    move_stock((int) $it['product_id'], (int) $s['store_id'], $u['id'], (int) $it['qty'], 'void', $s['receipt_no'], $s['id']);
                }
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        log_activity($u, 'void', 'Voided sale of ' . inr((int) $s['total']) . ': ' . $reason, $s['receipt_no'], (int) $s['store_id']);
        json_out(['sale' => load_sale('id', $s['id'])]);

    // ---------------- Reports ----------------
    case 'report':
        require_manager();
        [$from, $to] = date_range();
        $p = [$from, $to];
        $sf = '';
        if (!empty($_GET['store']) && $_GET['store'] !== 'all') {
            $sf = ' AND s.store_id = ' . (int) $_GET['store'];
        }
        $base = "FROM sales s WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf";
        $sum = q1("SELECT COUNT(*) AS sales, COALESCE(SUM(total),0) AS total, COALESCE(SUM(vat),0) AS vat, COALESCE(SUM(discount),0) AS discount $base", $p);
        $byMethod = q("SELECT method, COUNT(*) AS sales, SUM(total) AS total $base GROUP BY method", $p)->fetchAll();
        $byStaff = q("SELECT u.name, COUNT(*) AS sales, SUM(s.total) AS total FROM sales s JOIN users u ON u.id = s.user_id
                      WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY u.id, u.name ORDER BY total DESC", $p)->fetchAll();
        $byStore = q("SELECT st.name, COUNT(*) AS sales, SUM(s.total) AS total FROM sales s JOIN stores st ON st.id = s.store_id
                      WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY st.id, st.name ORDER BY total DESC", $p)->fetchAll();
        $byDay = q("SELECT DATE(s.created_at) AS day, COUNT(*) AS sales, SUM(s.total) AS total $base GROUP BY DATE(s.created_at) ORDER BY day", $p)->fetchAll();
        $top = q("SELECT i.name, i.variant, SUM(i.qty) AS qty, SUM(i.line_total) AS total FROM sale_items i JOIN sales s ON s.id = i.sale_id
                  WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY i.product_id, i.name, i.variant ORDER BY qty DESC, total DESC LIMIT 10", $p)->fetchAll();
        $toInt = function ($rows) {
            return array_map(function ($r) {
                foreach (['sales', 'total', 'qty'] as $k) {
                    if (isset($r[$k])) {
                        $r[$k] = (int) $r[$k];
                    }
                }
                return $r;
            }, $rows);
        };
        json_out([
            'summary' => array_map('intval', $sum),
            'by_method' => $toInt($byMethod),
            'by_staff' => $toInt($byStaff),
            'by_store' => $toInt($byStore),
            'by_day' => $toInt($byDay),
            'top' => $toInt($top),
        ]);

    // ---------------- Staff accounts ----------------
    case 'users':
        require_manager();
        // Removed staff keep their row (their old sales still show their name) but are left out here.
        $rows = q("SELECT id, name, username, role, active, store_id, area, commission_bp, max_below_bp, month_target, created_at FROM users WHERE username NOT LIKE '~%' ORDER BY active DESC, name")->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['store_id'] = $r['store_id'] === null ? null : (int) $r['store_id'];
            $r['active'] = (int) $r['active'];
            $r['commission_pct'] = ((int) $r['commission_bp']) / 100;
            $r['month_target'] = (int) $r['month_target'];
            $r['max_below_pct'] = $r['max_below_bp'] === null ? null : ((int) $r['max_below_bp']) / 100;
            unset($r['commission_bp'], $r['max_below_bp']);
        }
        unset($r);
        // Removed staff: shown apart, with the username they had, so they can be reactivated.
        $removed = [];
        foreach (q("SELECT id, name, role, store_id FROM users WHERE username LIKE '~removed~%' ORDER BY name")->fetchAll() as $r) {
            $m = json_decode((string) meta_get('removed_user_' . $r['id'], ''), true) ?: [];
            $removed[] = ['id' => (int) $r['id'], 'name' => $r['name'], 'role' => $r['role'], 'store_id' => $r['store_id'] === null ? null : (int) $r['store_id'],
                'username' => (string) ($m['u'] ?? ''), 'removed_at' => $m['at'] ?? null];
        }
        json_out(['users' => $rows, 'removed' => $removed]);

    // Remove forever: a removed login is closed for good (cannot be reactivated). The name stays on their old sales.
    case 'user_delete':
        need_post();
        $me = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $x = q1("SELECT * FROM users WHERE id = ? AND username LIKE '~removed~%'", [$id]);
        if (!$x) {
            fail('Remove the staff member first, then remove forever.', 404);
        }
        q('UPDATE users SET username = ?, pass_hash = ?, active = 0 WHERE id = ?', ['~deleted~' . $id, password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT), $id]);
        q('DELETE FROM meta WHERE k = ?', ['removed_user_' . $id]);
        q('DELETE FROM tokens WHERE user_id = ?', [$id]);
        log_activity($me, 'staff', 'Removed forever: ' . $x['name']);
        json_out(['ok' => true]);

    case 'user_restore':
        need_post();
        $me = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $x = q1("SELECT * FROM users WHERE id = ? AND username LIKE '~removed~%'", [$id]);
        if (!$x) {
            fail('That staff member is not in the removed list.', 404);
        }
        $username = strtolower(trim((string) ($b['username'] ?? '')));
        if (!preg_match('/^[a-z0-9._-]{3,50}$/', $username)) {
            fail('Enter a username (3+ letters/numbers, no spaces).');
        }
        if ($taken = q1('SELECT name FROM users WHERE username = ? AND id <> ?', [$username, $id])) {
            fail('The username ' . strtoupper($username) . ' is now used by ' . $taken['name'] . '. Choose another one.');
        }
        q('UPDATE users SET username = ?, active = 1 WHERE id = ?', [$username, $id]);
        q('DELETE FROM meta WHERE k = ?', ['removed_user_' . $id]);
        log_activity($me, 'staff', 'Reactivated staff account: ' . $x['name'] . ' (' . strtoupper($username) . ')');
        json_out(['ok' => true]);

    case 'user_save':
        need_post();
        $me = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $name = trim(mb_substr((string) ($b['name'] ?? ''), 0, 100));
        $username = strtolower(trim((string) ($b['username'] ?? '')));
        $role = in_array($b['role'] ?? '', ['manager', 'sales'], true) ? $b['role'] : 'staff';
        $commissionBp = max(0, min(10000, (int) round(((float) str_replace(',', '', (string) ($b['commission_pct'] ?? 0))) * 100)));
        $target = max(0, to_fils($b['month_target'] ?? 0));
        $area = trim(mb_substr((string) ($b['area'] ?? ''), 0, 120));
        $maxBelow = pct_to_bp($b['max_below_pct'] ?? '');
        if ($role !== 'sales') {
            $maxBelow = null;
            $commissionBp = 0;
            $target = 0;
            $area = '';
        }
        $active = empty($b['active']) ? 0 : 1;
        $pass = (string) ($b['password'] ?? '');
        $userStore = (int) ($b['store_id'] ?? 0);
        $userStore = $userStore && q1('SELECT id FROM stores WHERE id = ?', [$userStore]) ? $userStore : null;
        if ($name === '' || !preg_match('/^[a-z0-9._-]{3,50}$/', $username)) {
            fail('Enter a name and a username (3+ letters/numbers, no spaces).');
        }
        $clash = q1('SELECT id FROM users WHERE username = ? AND id <> ?', [$username, $id]);
        if ($clash) {
            fail('That username is already taken.');
        }
        if ($id === $me['id'] && (!$active || $role !== 'manager')) {
            fail('You cannot remove your own manager access.');
        }
        if ($id) {
            q('UPDATE users SET name = ?, username = ?, role = ?, active = ?, store_id = ?, commission_bp = ?, month_target = ?, area = ?, max_below_bp = ? WHERE id = ?',
                [$name, $username, $role, $active, $userStore, $commissionBp, $target, $area, $maxBelow, $id]);
            if ($pass !== '') {
                if (strlen($pass) < 8) {
                    fail('Password needs at least 8 characters.');
                }
                q('UPDATE users SET pass_hash = ? WHERE id = ?', [password_hash($pass, PASSWORD_DEFAULT), $id]);
                q('DELETE FROM tokens WHERE user_id = ?', [$id]);
            }
            if (!$active) {
                q('DELETE FROM tokens WHERE user_id = ?', [$id]);
            }
        } else {
            if (strlen($pass) < 8) {
                fail('Password needs at least 8 characters.');
            }
            $id = insert('users', [
                'name' => $name,
                'username' => $username,
                'pass_hash' => password_hash($pass, PASSWORD_DEFAULT),
                'role' => $role,
                'active' => $active,
                'store_id' => $userStore,
                'commission_bp' => $commissionBp,
                'month_target' => $target,
                'area' => $area,
                'max_below_bp' => $maxBelow,
                'created_at' => now(),
            ]);
        }
        log_activity($me, 'staff', ($b['id'] ?? 0 ? 'Updated' : 'Added') . ' staff account: ' . $name . ' (' . role_label($role) . ($role === 'sales' ? ', commission ' . ($commissionBp / 100) . '%, price limit ' . ($maxBelow === null ? 'none' : ($maxBelow / 100) . '% below list') : '') . ($active ? '' : ', switched off') . ')' . ($pass !== '' && ($b['id'] ?? 0) ? ', new password' : ''));
        json_out(['ok' => true, 'id' => $id]);

    // Move a staff member to a store (store_id 0 = all stores, chosen on the device), or switch their login off.
    case 'user_store':
        need_post();
        $me = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $x = q1("SELECT * FROM users WHERE id = ? AND username NOT LIKE '~%'", [$id]);
        if (!$x) {
            fail('That staff account is not there any more.', 404);
        }
        if (!empty($b['switch_off'])) {
            if ($id === (int) $me['id']) {
                fail('You cannot switch off your own login.');
            }
            q('UPDATE users SET active = 0 WHERE id = ?', [$id]);
            q('DELETE FROM tokens WHERE user_id = ?', [$id]);
            log_activity($me, 'staff', 'Switched off login: ' . $x['name']);
            json_out(['ok' => true]);
        }
        $sid = (int) ($b['store_id'] ?? 0);
        $st = $sid ? q1('SELECT * FROM stores WHERE id = ?', [$sid]) : null;
        if ($sid && !$st) {
            fail('Store not found.', 404);
        }
        q('UPDATE users SET store_id = ? WHERE id = ?', [$st ? $sid : null, $id]);
        log_activity($me, 'staff', $x['name'] . ' now works at ' . ($st ? $st['name'] : 'all stores'), '', $st ? $sid : null);
        json_out(['ok' => true]);

    case 'user_remove':
        need_post();
        $me = require_manager();
        $id = (int) ($b['id'] ?? 0);
        $x = q1('SELECT * FROM users WHERE id = ?', [$id]);
        if (!$x || strpos($x['username'], '~') === 0) {
            fail('That staff account is not there any more.', 404);
        }
        if ($id === (int) $me['id']) {
            fail('You cannot remove your own login.');
        }
        // Their sales and history stay with their name; the login is closed and the username can be used again.
        meta_set('removed_user_' . $id, json_encode(['u' => $x['username'], 'at' => now()]));
        q('UPDATE users SET active = 0, username = ? WHERE id = ?', ['~removed~' . $id, $id]);
        q('DELETE FROM tokens WHERE user_id = ?', [$id]);
        log_activity($me, 'staff', 'Removed staff account: ' . $x['name'] . ' (' . strtoupper($x['username']) . ')');
        json_out(['ok' => true]);

    // ---------------- Stores ----------------
    case 'stores':
        $u = require_user();
        json_out(['stores' => stores_list($u['role'] !== 'manager')]);

    case 'store_save':
        need_post();
        require_manager();
        $id = (int) ($b['id'] ?? 0);
        $data = [
            'name' => trim(mb_substr((string) ($b['name'] ?? ''), 0, 80)),
            'address' => trim(mb_substr((string) ($b['address'] ?? ''), 0, 255)),
            'phone' => trim(mb_substr((string) ($b['phone'] ?? ''), 0, 40)),
            'code' => strtoupper(trim((string) ($b['code'] ?? ''))),
            'active' => empty($b['active']) ? 0 : 1,
        ];
        if ($data['name'] === '') {
            fail('Store name is needed.');
        }
        if ($data['code'] !== '' && !preg_match('/^[A-Z0-9]{2,6}$/', $data['code'])) {
            fail('Store code: 2 to 6 letters or numbers, e.g. KNR.');
        }
        if ($data['code'] !== '' && q1('SELECT id FROM stores WHERE code = ? AND id <> ?', [$data['code'], $id])) {
            fail('Another store already uses the code ' . $data['code'] . '.');
        }
        if ($id) {
            if (!q1('SELECT id FROM stores WHERE id = ?', [$id])) {
                fail('Store not found.', 404);
            }
            if (!$data['active'] && !q1('SELECT id FROM stores WHERE active = 1 AND id <> ?', [$id])) {
                fail('At least one store has to stay open.');
            }
            q('UPDATE stores SET name = ?, address = ?, phone = ?, code = ?, active = ? WHERE id = ?', [$data['name'], $data['address'], $data['phone'], $data['code'], $data['active'], $id]);
        } else {
            $data['created_at'] = now();
            $id = insert('stores', $data);
        }
        log_activity(current_user(), 'store', 'Saved store: ' . $data['name'] . ($data['active'] ? '' : ' (closed)'));
        json_out(['ok' => true, 'id' => $id, 'stores' => stores_list()]);

    // ---------------- Settings (managers) ----------------
    case 'settings_get':
        require_manager();
        $keys = rzp_keys();
        json_out([
            'razorpay_mode' => rzp_mode() === 'demo' ? 'demo' : (rzp_test_keys() ? 'test' : 'live'),
            'razorpay_key_saved' => (bool) $keys,
            'razorpay_key_from' => $keys ? $keys['from'] : '',
            'razorpay_key_id' => $keys ? $keys['id'] : '',
            'razorpay_test' => rzp_test_keys(),
            'store_gstin' => (string) cfg('store_gstin', ''),
            'store_upi' => (string) cfg('store_upi', ''),
            'store_upi_name' => (string) cfg('store_upi_name', ''),
            'websites' => (function () { require_once __DIR__ . '/lib/website.php'; return web_links_status(); })(),
            'web_coupons' => (bool) meta_get('set_web_coupons'),
        ]);

    // Start fresh: all store sales are deleted (after a backup) and receipt numbers start again at 10000.
    // Products, stock counts, customers, staff, stores and settings stay. Nothing on fomaxo.in is touched.
    case 'sales_reset':
        need_post();
        $me = require_manager();
        if (strtoupper(trim((string) ($b['confirm'] ?? ''))) !== 'DELETE') {
            fail('Type DELETE to confirm.');
        }
        $r = sales_reset($me, !empty($b['restock']));
        $h = history_reset($me, !empty($b['activity']), !empty($b['moves']), !empty($b['customers']));
        if ($h) {
            log_activity($me, 'reset', 'Started fresh: also cleared ' . implode(', ', array_keys(array_filter(['activity log' => !empty($b['activity']), 'stock history' => !empty($b['moves']), 'customers' => !empty($b['customers'])]))) . '. Backup: ' . $h);
        }
        json_out(['ok' => true, 'deleted' => $r['deleted'], 'backup' => $r['backup']]);

    case 'settings_save':
        need_post();
        $u = require_manager();
        $changes = [];
        $kid = preg_replace('/\s+/', '', (string) ($b['razorpay_key_id'] ?? ''));
        $ksec = preg_replace('/\s+/', '', (string) ($b['razorpay_key_secret'] ?? ''));
        // Check the Practice / Test / Live choice against the keys it will use before anything is saved.
        $m = in_array($b['razorpay_mode'] ?? '', ['live', 'test'], true) ? $b['razorpay_mode'] : 'demo';
        if (isset($b['razorpay_mode']) && $m !== 'demo') {
            $cur = rzp_keys();
            $useKid = $kid !== '' ? $kid : ($cur && !($cur['from'] === 'app' && !empty($b['remove_razorpay_keys'])) ? $cur['id'] : '');
            if ($useKid === '') {
                fail('Add your Razorpay keys first, then switch Razorpay on.');
            }
            if ($m === 'live' && strpos($useKid, 'rzp_live_') !== 0) {
                fail('Live needs live keys. In Razorpay switch to Live Mode → Account & Settings → API Keys, and enter the Key Id (starts with rzp_live_) and Key Secret here.');
            }
            if ($m === 'test' && strpos($useKid, 'rzp_test_') !== 0) {
                fail('These are live keys, so payments would be real. Choose LIVE, or enter test keys (rzp_test_…).');
            }
        }
        if ($kid !== '' || $ksec !== '') {
            if (!preg_match('/^rzp_(test|live)_[A-Za-z0-9]{8,40}$/', $kid) || strlen($ksec) < 10 || strlen($ksec) > 100) {
                fail('Paste both the Key Id (starts with rzp_live_ or rzp_test_) and the Key Secret from Razorpay → Account & Settings → API Keys.');
            }
            meta_set('set_razorpay_key_id', $kid);
            meta_set('set_razorpay_key_secret', $ksec);
            q("DELETE FROM meta WHERE k = 'rzp_no_qr'");   // new account: try UPI QR codes again
            $changes[] = 'Razorpay keys saved';
        }
        if (!empty($b['remove_razorpay_keys'])) {
            q("DELETE FROM meta WHERE k IN ('set_razorpay_key_id', 'set_razorpay_key_secret', 'rzp_no_qr')");
            $changes[] = 'Razorpay keys removed';
        }
        if (isset($b['razorpay_mode'])) {
            meta_set('set_razorpay_mode', $m);
            $changes[] = 'Razorpay: ' . ['live' => 'LIVE (real money)', 'test' => 'test (no real money)', 'demo' => 'practice'][$m];
        }
        if (array_key_exists('store_upi_name', $b)) {
            // The name on the UPI account: customers' UPI apps show it, so the till shows it too.
            meta_set('set_store_upi_name', mb_strtoupper(trim(mb_substr(preg_replace('/\s+/', ' ', (string) $b['store_upi_name']), 0, 60))));
        }
        if (array_key_exists('store_upi', $b)) {
            $vpa = strtolower(preg_replace('/\s+/', '', (string) $b['store_upi']));
            if ($vpa !== '' && !preg_match('/^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/', $vpa)) {
                fail('A UPI ID looks like name@bank, e.g. fomaxo@ybl or 9876543210@paytm.');
            }
            meta_set('set_store_upi', $vpa);
            $changes[] = $vpa === '' ? 'store UPI ID cleared' : 'store UPI ID set';
        }
        if (array_key_exists('store_gstin', $b)) {
            $gst = strtoupper(preg_replace('/\s+/', '', (string) $b['store_gstin']));
            if ($gst !== '' && !preg_match('/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/', $gst)) {
                fail('A GSTIN has 15 characters, e.g. 32ABCDE1234F1Z5.');
            }
            meta_set('set_store_gstin', $gst);
            $changes[] = $gst === '' ? 'GSTIN cleared (no GST)' : 'GSTIN set (GST on)';
        }
        if (array_key_exists('web_coupons', $b)) {
            meta_set('set_web_coupons', empty($b['web_coupons']) ? '' : '1');
            $changes[] = empty($b['web_coupons']) ? 'website coupons off' : 'website coupons on';
        }
        app_settings(true);
        log_activity($u, 'settings', 'Settings: ' . implode(', ', $changes ?: ['no change']));
        json_out(['ok' => true]);

    // ---------------- Owner: team performance & activity ----------------
    case 'team':
        require_manager();
        [$from, $to] = date_range();
        $p = [$from, $to];
        $sf = (!empty($_GET['store']) && $_GET['store'] !== 'all') ? ' AND s.store_id = ' . (int) $_GET['store'] : '';
        $users = q('SELECT u.id, u.name, u.username, u.role, u.active, u.store_id, st.name AS store_name,
                           (SELECT MAX(last_used) FROM tokens t WHERE t.user_id = u.id) AS last_seen
                    FROM users u LEFT JOIN stores st ON st.id = u.store_id ORDER BY u.active DESC, u.name')->fetchAll();
        $paid = [];
        foreach (q("SELECT s.user_id, COUNT(*) AS sales, SUM(s.total) AS total, SUM(s.discount) AS discount,
                           MAX(s.created_at) AS last_sale
                    FROM sales s WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY s.user_id", $p)->fetchAll() as $r) {
            $paid[(int) $r['user_id']] = $r;
        }
        $items = [];
        foreach (q("SELECT s.user_id, SUM(i.qty) AS qty FROM sale_items i JOIN sales s ON s.id = i.sale_id
                    WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY s.user_id", $p)->fetchAll() as $r) {
            $items[(int) $r['user_id']] = (int) $r['qty'];
        }
        $voids = [];
        foreach (q("SELECT s.user_id, COUNT(*) AS n, SUM(s.total) AS total FROM sales s
                    WHERE s.status = 'void' AND s.created_at BETWEEN ? AND ?$sf GROUP BY s.user_id", $p)->fetchAll() as $r) {
            $voids[(int) $r['user_id']] = $r;
        }
        $methods = [];
        foreach (q("SELECT s.user_id, s.method, SUM(s.total) AS total FROM sales s
                    WHERE s.status = 'paid' AND s.created_at BETWEEN ? AND ?$sf GROUP BY s.user_id, s.method", $p)->fetchAll() as $r) {
            $methods[(int) $r['user_id']][$r['method']] = (int) $r['total'];
        }
        $out = [];
        foreach ($users as $x) {
            $id = (int) $x['id'];
            $pd = $paid[$id] ?? null;
            $out[] = [
                'id' => $id, 'name' => $x['name'], 'username' => $x['username'], 'role' => $x['role'],
                'removed' => strpos($x['username'], '~') === 0, 'deleted' => strpos($x['username'], '~deleted~') === 0, 'removed_info' => strpos($x['username'], '~') === 0 ? (json_decode((string) meta_get('removed_user_' . $id, ''), true) ?: null) : null,
                'active' => (int) $x['active'], 'store_name' => $x['store_name'],
                'last_seen' => $x['last_seen'],
                'online' => $x['last_seen'] && strtotime($x['last_seen']) > time() - 300,
                'sales' => $pd ? (int) $pd['sales'] : 0,
                'total' => $pd ? (int) $pd['total'] : 0,
                'discount' => $pd ? (int) $pd['discount'] : 0,
                'last_sale' => $pd ? $pd['last_sale'] : null,
                'items' => $items[$id] ?? 0,
                'voids' => isset($voids[$id]) ? (int) $voids[$id]['n'] : 0,
                'void_total' => isset($voids[$id]) ? (int) $voids[$id]['total'] : 0,
                'methods' => (object) ($methods[$id] ?? []),
            ];
        }
        usort($out, function ($a, $b) {
            return $b['total'] <=> $a['total'] ?: strcmp($a['name'], $b['name']);
        });
        json_out(['team' => $out]);

    case 'activity':
        require_manager();
        [$from, $to] = date_range();
        $params = [$from, $to];
        $where = 'a.created_at BETWEEN ? AND ?';
        if (!empty($_GET['user'])) {
            $where .= ' AND a.user_id = ?';
            $params[] = (int) $_GET['user'];
        }
        if (!empty($_GET['store']) && $_GET['store'] !== 'all') {
            $where .= ' AND a.store_id = ?';
            $params[] = (int) $_GET['store'];
        }
        $rows = q("SELECT a.action, a.detail, a.ref, a.created_at, u.name AS user_name, st.name AS store_name
                   FROM activity a JOIN users u ON u.id = a.user_id LEFT JOIN stores st ON st.id = a.store_id
                   WHERE $where ORDER BY a.id DESC LIMIT 400", $params)->fetchAll();
        json_out(['activity' => $rows]);

    // ---------------- Owner's rules: commission per product and price limits ----------------
    case 'product_rules':
        require_manager();
        $rows = q('SELECT id, name, variant, category, price, active, com_kind, com_val, max_below_bp FROM products ORDER BY category, name, variant')->fetchAll();
        json_out(['products' => array_map(function ($r) {
            return ['id' => (int) $r['id'], 'name' => $r['name'], 'variant' => $r['variant'], 'category' => $r['category'], 'price' => (int) $r['price'], 'active' => (int) $r['active'],
                'com_kind' => (string) $r['com_kind'], 'com_val' => (int) $r['com_val'], 'max_below_pct' => $r['max_below_bp'] === null ? null : ((int) $r['max_below_bp']) / 100];
        }, $rows)]);

    case 'product_rules_save':
        need_post();
        $me = require_manager();
        $n = 0;
        foreach ((array) ($b['items'] ?? []) as $it) {
            $kind = in_array($it['com_kind'] ?? '', ['pct', 'amt'], true) ? $it['com_kind'] : '';
            $raw = trim((string) ($it['com_val'] ?? ''));
            $val = 0;
            if ($kind === 'pct') {
                $val = (int) pct_to_bp($raw);
            } elseif ($kind === 'amt') {
                $val = max(0, to_fils($raw));
            }
            if ($raw === '') {
                $kind = '';
                $val = 0;
            }
            $n += q('UPDATE products SET com_kind = ?, com_val = ?, max_below_bp = ? WHERE id = ?', [$kind, $val, pct_to_bp($it['max_below_pct'] ?? ''), (int) ($it['id'] ?? 0)])->rowCount();
        }
        log_activity($me, 'settings', 'Sales executive rules changed for ' . $n . ' product' . ($n === 1 ? '' : 's'));
        json_out(['ok' => true, 'changed' => $n]);

    case 'chat_unread':
        $u = require_user();
        json_out(['unread' => ($u['role'] === 'manager' || is_exec($u)) ? chat_unread($u) : 0]);

    case 'chat_list':
        // Managers: one row per sales executive, newest conversation first.
        require_manager();
        $rows = [];
        foreach (execs_list() as $x) {
            $last = q1('SELECT body, customer_id, sale_id, from_id, created_at FROM chat_messages WHERE exec_id = ? ORDER BY id DESC LIMIT 1', [$x['id']]);
            $n = (int) q1('SELECT COUNT(*) AS n FROM chat_messages WHERE exec_id = ? AND read_mgr = 0', [$x['id']])['n'];
            $rows[] = ['exec_id' => $x['id'], 'name' => $x['name'], 'area' => $x['area'] ?? '', 'unread' => $n,
                'last' => $last ? ($last['body'] !== '' ? $last['body'] : ($last['sale_id'] ? '🧾 Sale' : '👤 Client')) : '',
                'last_mine' => $last ? (int) $last['from_id'] !== $x['id'] : false, 'last_at' => $last['created_at'] ?? null];
        }
        usort($rows, function ($a, $b) { return strcmp((string) $b['last_at'], (string) $a['last_at']); });
        json_out(['chats' => $rows]);

    case 'chat':
        $u = require_user();
        if ($u['role'] === 'manager') {
            $ex = (int) ($_GET['exec'] ?? 0);
            if (!$ex) {
                fail('Pick a sales executive.');
            }
            q('UPDATE chat_messages SET read_mgr = 1 WHERE exec_id = ? AND read_mgr = 0', [$ex]);
        } elseif (is_exec($u)) {
            $ex = (int) $u['id'];
            q('UPDATE chat_messages SET read_exec = 1 WHERE exec_id = ? AND read_exec = 0', [$ex]);
        } else {
            fail('Chat is for sales executives and managers.', 403);
        }
        json_out(['messages' => chat_query($ex, (int) ($_GET['after'] ?? 0)), 'unread' => chat_unread($u)]);

    case 'chat_send':
        need_post();
        $u = require_user();
        $mgr = $u['role'] === 'manager';
        if (!$mgr && !is_exec($u)) {
            fail('Chat is for sales executives and managers.', 403);
        }
        $ex = $mgr ? (int) ($b['exec_id'] ?? 0) : (int) $u['id'];
        if ($mgr && !q1("SELECT id FROM users WHERE id = ? AND role = 'sales'", [$ex])) {
            fail('Pick a sales executive.');
        }
        $body = trim(mb_substr((string) ($b['body'] ?? ''), 0, 1000));
        $cid = (int) ($b['customer_id'] ?? 0) ?: null;
        $sid = (int) ($b['sale_id'] ?? 0) ?: null;
        if ($cid) {
            $c = q1('SELECT id, exec_id FROM customers WHERE id = ?', [$cid]);
            if (!$c || !client_visible($u, ['exec_id' => $c['exec_id'] === null ? null : (int) $c['exec_id']])) {
                fail('Client not found.');
            }
        }
        if ($sid) {
            $s = q1('SELECT id, user_id, exec_id FROM sales WHERE id = ?', [$sid]);
            if (!$s || (!$mgr && (int) $s['user_id'] !== (int) $u['id'] && (int) $s['exec_id'] !== (int) $u['id'])) {
                fail('Sale not found.');
            }
        }
        if ($body === '' && !$cid && !$sid) {
            fail('Type a message.');
        }
        $id = insert('chat_messages', ['exec_id' => $ex, 'from_id' => $u['id'], 'body' => $body, 'customer_id' => $cid, 'sale_id' => $sid,
            'read_exec' => $mgr ? 0 : 1, 'read_mgr' => $mgr ? 1 : 0, 'created_at' => now()]);
        json_out(['ok' => true, 'id' => $id]);

    case 'price_ask':
        // A sales executive asks a manager to allow a price below their limit.
        need_post();
        $u = require_user();
        $p = q1('SELECT id, price FROM products WHERE id = ?', [(int) ($b['product_id'] ?? 0)]);
        $price = (int) ($b['price'] ?? -1);
        if (!$p || $price < 0) {
            fail('Pick the product and price.');
        }
        q("UPDATE price_requests SET status = 'cancelled' WHERE user_id = ? AND product_id = ? AND status = 'pending'", [$u['id'], $p['id']]);
        $id = insert('price_requests', ['user_id' => $u['id'], 'product_id' => $p['id'], 'customer_name' => mb_substr((string) ($b['customer_name'] ?? ''), 0, 100),
            'customer_phone' => mb_substr((string) ($b['customer_phone'] ?? ''), 0, 30), 'list_price' => (int) $p['price'], 'price' => $price,
            'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 200)), 'status' => 'pending', 'used' => 0, 'created_at' => now()]);
        log_activity($u, 'price', 'Asked to sell at ' . inr($price) . ' (list ' . inr((int) $p['price']) . ')');
        json_out(['ok' => true, 'id' => $id]);

    case 'price_requests':
        $u = require_user();
        if (!empty($_GET['id'])) {
            $r = price_requests_query('r.id = ?' . ($u['role'] === 'manager' ? '' : ' AND r.user_id = ' . (int) $u['id']), [(int) $_GET['id']]);
            json_out(['request' => $r[0] ?? null]);
        }
        if ($u['role'] !== 'manager') {
            json_out(['requests' => []]);
        }
        json_out(['requests' => price_requests_query("r.status = 'pending' AND r.created_at > ?", [date('Y-m-d H:i:s', time() - 86400)])]);

    case 'price_decide':
        need_post();
        $me = require_manager();
        $r = q1("SELECT * FROM price_requests WHERE id = ? AND status = 'pending'", [(int) ($b['id'] ?? 0)]);
        if (!$r) {
            fail('Already answered.', 404);
        }
        $ok = !empty($b['approve']);
        q('UPDATE price_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?', [$ok ? 'approved' : 'rejected', $me['id'], now(), $r['id']]);
        log_activity($me, 'price', ($ok ? 'Allowed' : 'Refused') . ' price ' . inr((int) $r['price']) . ' (list ' . inr((int) $r['list_price']) . ')');
        json_out(['ok' => true]);

    // ---------------- Sales executives: My day, clients, calls, feedback ----------------
    case 'execs':
        require_user();
        json_out(['execs' => execs_list()]);

    case 'my_day':
        $u = require_user();
        $uid = $u['role'] === 'manager' && !empty($_GET['user']) ? (int) $_GET['user'] : (int) $u['id'];
        json_out(my_day($uid));

    case 'clients':
        $u = require_user();
        json_out(['clients' => clients_list($u, trim((string) ($_GET['q'] ?? '')), (string) ($_GET['exec'] ?? ''), trim((string) ($_GET['area'] ?? ''))),
            'areas' => array_values(array_filter(array_column(q("SELECT DISTINCT area FROM customers WHERE area <> '' ORDER BY area")->fetchAll(), 'area')))]);

    case 'client_get':
        $u = require_user();
        json_out(['client' => client_get($u, (int) ($_GET['id'] ?? 0))]);

    case 'client_save':
        need_post();
        $u = require_user();
        $id = (int) ($b['id'] ?? 0);
        $name = (string) ($b['name'] ?? '');
        $area = trim(mb_substr((string) ($b['area'] ?? ''), 0, 80));
        if ($id) {
            $c = q1('SELECT * FROM customers WHERE id = ?', [$id]);
            if (!$c || !client_visible($u, $c)) {
                fail('Client not found.', 404);
            }
            $phone = normalize_phone($b['phone'] ?? '');
            if (strlen(preg_replace('/\D/', '', $phone)) >= 7 && $phone !== $c['phone']) {
                if (q1('SELECT id FROM customers WHERE phone = ? AND id <> ?', [$phone, $id])) {
                    fail('Another client already has that mobile number.');
                }
                q('UPDATE customers SET phone = ? WHERE id = ?', [$phone, $id]);
            }
            find_or_create_customer(strpos($c['phone'], 'e:') === 0 ? '' : ($phone ?: $c['phone']), $name, (string) ($b['email'] ?? ''));
        } else {
            $id = find_or_create_customer($b['phone'] ?? '', $name, (string) ($b['email'] ?? ''));
            if (!$id) {
                fail('Type the client’s mobile number.');
            }
            $c = q1('SELECT * FROM customers WHERE id = ?', [$id]);
            if (!client_visible($u, $c)) {
                fail('This number is a client of another sales executive. Ask a manager.');
            }
        }
        $execId = $c['exec_id'] ?? null;
        if ($u['role'] === 'manager' && array_key_exists('exec_id', $b)) {
            $execId = (int) $b['exec_id'] ?: null;
            if ($execId && !q1("SELECT id FROM users WHERE id = ? AND role = 'sales'", [$execId])) {
                fail('Pick a sales executive.');
            }
        } elseif (is_exec($u) && !$execId) {
            $execId = (int) $u['id'];
        }
        q('UPDATE customers SET area = ?, exec_id = ? WHERE id = ?', [$area, $execId, $id]);
        log_activity($u, 'client', 'Saved client ' . trim($name ?: (string) $c['name']) . ($area !== '' ? ' (' . $area . ')' : ''));
        json_out(['client' => client_get($u, $id)]);

    case 'client_assign':
        // Managers: give clients (picked, or everyone in an area) to a sales executive. exec_id 0 = nobody.
        need_post();
        $me = require_manager();
        $execId = (int) ($b['exec_id'] ?? 0) ?: null;
        $ex = $execId ? q1("SELECT id, name FROM users WHERE id = ? AND role = 'sales'", [$execId]) : null;
        if ($execId && !$ex) {
            fail('Pick a sales executive.');
        }
        $n = 0;
        if (!empty($b['area'])) {
            $n = q('UPDATE customers SET exec_id = ? WHERE area = ?', [$execId, (string) $b['area']])->rowCount();
        } else {
            foreach ((array) ($b['ids'] ?? []) as $cid) {
                $n += q('UPDATE customers SET exec_id = ? WHERE id = ?', [$execId, (int) $cid])->rowCount();
            }
        }
        log_activity($me, 'client', $n . ' client' . ($n === 1 ? '' : 's') . (!empty($b['area']) ? ' in ' . $b['area'] : '') . ' given to ' . ($ex ? $ex['name'] : 'nobody'));
        json_out(['ok' => true, 'changed' => $n]);

    case 'client_price_delete':
        need_post();
        $u = require_user();
        if (!in_array($u['role'], ['manager', 'sales'], true)) {
            fail('Only a sales executive or manager can change client prices.', 403);
        }
        $c = q1('SELECT * FROM customers WHERE id = ?', [(int) ($b['customer_id'] ?? 0)]);
        if (!$c || !client_visible($u, $c)) {
            fail('Client not found.', 404);
        }
        q('DELETE FROM client_prices WHERE customer_id = ? AND product_id = ?', [$c['id'], (int) ($b['product_id'] ?? 0)]);
        json_out(['client' => client_get($u, (int) $c['id'])]);

    case 'followups':
        $u = require_user();
        $tab = $_GET['tab'] ?? 'due';
        $where = ['1 = 1'];
        $p = [];
        if ($u['role'] !== 'manager') {
            $where[] = 'f.owner_id = ?';
            $p[] = $u['id'];
        } elseif (!empty($_GET['owner'])) {
            $where[] = 'f.owner_id = ?';
            $p[] = (int) $_GET['owner'];
        }
        if (!empty($_GET['count'])) {
            $p[] = day_end();
            json_out(['due' => (int) q1('SELECT COUNT(*) AS n FROM followups f WHERE ' . implode(' AND ', $where) . " AND f.status = 'open' AND f.due <= ?", $p)['n']]);
        }
        if ($tab === 'later') {
            $where[] = "f.status = 'open' AND f.due > ?";
            $p[] = day_end();
            $list = followups_query(implode(' AND ', $where), $p);
        } elseif ($tab === 'done') {
            $where[] = "f.status <> 'open'";
            $list = followups_query(implode(' AND ', $where), $p, 'f.closed_at DESC, f.id DESC', 150);
        } else {
            $where[] = "f.status = 'open' AND f.due <= ?";
            $p[] = day_end();
            $list = followups_query(implode(' AND ', $where), $p);
        }
        json_out(['followups' => $list]);

    case 'followup_save':
        need_post();
        $u = require_user();
        $id = (int) ($b['id'] ?? 0);
        $due = clean_date($b['due'] ?? '', date('Y-m-d', time() + 86400));
        $reason = trim(mb_substr((string) ($b['reason'] ?? ''), 0, 255));
        $old = $id ? q1('SELECT * FROM followups WHERE id = ?', [$id]) : null;
        if ($id && (!$old || ($u['role'] !== 'manager' && (int) $old['owner_id'] !== (int) $u['id']))) {
            fail('Call not found.', 404);
        }
        $customerId = (int) ($b['customer_id'] ?? 0) ?: null;
        $phone = normalize_phone($b['phone'] ?? '');
        $name = trim(mb_substr((string) ($b['name'] ?? ''), 0, 100));
        if (!$customerId && strlen(preg_replace('/\D/', '', $phone)) >= 7) {
            $customerId = find_or_create_customer($phone, $name);
        }
        if (!$customerId && !$old) {
            fail('Type the customer’s mobile number so they can be called.');
        }
        $cust = $customerId ? q1('SELECT * FROM customers WHERE id = ?', [$customerId]) : null;
        // Who calls: the manager may pick anyone; a sales executive calls their own; staff hand it to the client's executive.
        $owner = $old ? (int) $old['owner_id'] : (int) $u['id'];
        if ($u['role'] === 'manager' && !empty($b['owner_id'])) {
            $owner = (int) $b['owner_id'];
        } elseif (!$old && !is_exec($u) && $cust && $cust['exec_id']) {
            $owner = (int) $cust['exec_id'];
        }
        if (!q1("SELECT id FROM users WHERE id = ? AND username NOT LIKE '~%'", [$owner])) {
            fail('Pick who should call.');
        }
        if (is_exec($u) && $cust && !$cust['exec_id']) {
            q('UPDATE customers SET exec_id = ? WHERE id = ?', [$u['id'], $customerId]);
        }
        $saleId = (int) ($b['sale_id'] ?? 0) ?: null;
        if ($old) {
            q("UPDATE followups SET owner_id = ?, due = ?, reason = ?, status = 'open', closed_at = NULL WHERE id = ?", [$owner, $due . ' 00:00:00', $reason, $id]);
        } else {
            $id = insert('followups', [
                'owner_id' => $owner, 'created_by' => $u['id'], 'store_id' => $u['store_id'] ?? null,
                'customer_id' => $customerId, 'sale_id' => $saleId, 'name' => $name ?: (string) ($cust['name'] ?? ''), 'phone' => $phone ?: (string) ($cust['phone'] ?? ''),
                'due' => $due . ' 00:00:00', 'reason' => $reason, 'status' => 'open', 'tries' => 0, 'outcome' => '', 'created_at' => now(),
            ]);
        }
        log_activity($u, 'followup', 'Call back ' . ($name ?: (string) ($cust['name'] ?? $phone)) . ' on ' . $due . ($reason !== '' ? ': ' . $reason : ''));
        json_out(['ok' => true, 'id' => $id]);

    case 'followup_result':
        // done = spoke to them; no_answer = try again tomorrow; not_interested = closed.
        need_post();
        $u = require_user();
        $f = q1('SELECT * FROM followups WHERE id = ?', [(int) ($b['id'] ?? 0)]);
        if (!$f || ($u['role'] !== 'manager' && (int) $f['owner_id'] !== (int) $u['id'])) {
            fail('Call not found.', 404);
        }
        $note = trim(mb_substr((string) ($b['note'] ?? ''), 0, 255));
        $res = (string) ($b['result'] ?? '');
        if ($res === 'no_answer') {
            $next = clean_date($b['due'] ?? '', date('Y-m-d', time() + 86400));
            q('UPDATE followups SET tries = tries + 1, due = ?, outcome = ? WHERE id = ?', [$next . ' 00:00:00', $note !== '' ? $note : 'No answer', $f['id']]);
        } elseif (in_array($res, ['done', 'not_interested'], true)) {
            q('UPDATE followups SET status = ?, outcome = ?, closed_at = ?, tries = tries + 1 WHERE id = ?', [$res, $note, now(), $f['id']]);
            if ($res === 'done' && !empty($b['again_due'])) {
                insert('followups', [
                    'owner_id' => $f['owner_id'], 'created_by' => $u['id'], 'store_id' => $f['store_id'], 'customer_id' => $f['customer_id'], 'sale_id' => $f['sale_id'],
                    'name' => $f['name'], 'phone' => $f['phone'], 'due' => clean_date($b['again_due']) . ' 00:00:00', 'reason' => $note !== '' ? $note : $f['reason'],
                    'status' => 'open', 'tries' => 0, 'outcome' => '', 'created_at' => now(),
                ]);
            }
        } elseif ($res === 'reopen') {
            q("UPDATE followups SET status = 'open', closed_at = NULL, due = ? WHERE id = ?", [day_start(), $f['id']]);
        } else {
            fail('Pick what happened.');
        }
        $label = ['done' => 'Called', 'no_answer' => 'No answer', 'not_interested' => 'Not interested', 'reopen' => 'Call again'][$res];
        log_activity($u, 'followup', $label . ': ' . ($f['name'] ?: $f['phone']) . ($note !== '' ? ' - ' . $note : ''));
        json_out(['ok' => true]);

    case 'feedback':
        need_post();
        $u = require_user();
        $rating = (int) ($b['rating'] ?? 0);
        if ($rating < 1 || $rating > 5) {
            fail('Pick how the customer felt.');
        }
        $s = q1('SELECT id, user_id, exec_id, customer_id, store_id FROM sales WHERE id = ?', [(int) ($b['sale_id'] ?? 0)]);
        if (!$s || ($u['role'] !== 'manager' && (int) $s['user_id'] !== (int) $u['id'] && (int) $s['exec_id'] !== (int) $u['id'])) {
            fail('Sale not found.', 404);
        }
        $comment = trim(mb_substr((string) ($b['comment'] ?? ''), 0, 255));
        q('DELETE FROM feedback WHERE sale_id = ?', [$s['id']]);
        insert('feedback', ['sale_id' => $s['id'], 'customer_id' => $s['customer_id'], 'exec_id' => $s['exec_id'], 'user_id' => $u['id'],
            'store_id' => $s['store_id'], 'rating' => $rating, 'comment' => $comment, 'created_at' => now()]);
        json_out(['ok' => true]);

    case 'exec_team':
        // Managers: how each sales executive is doing.
        require_manager();
        [$from, $to] = date_range();
        $sf = (!empty($_GET['store']) && $_GET['store'] !== 'all') ? ' AND s.store_id = ' . (int) $_GET['store'] : '';
        $execs = q("SELECT u.id, u.name, u.active, u.area, u.commission_bp, u.max_below_bp, u.month_target, st.name AS store_name,
                           (SELECT MAX(last_used) FROM tokens t WHERE t.user_id = u.id) AS last_seen
                    FROM users u LEFT JOIN stores st ON st.id = u.store_id
                    WHERE u.role = 'sales' AND u.username NOT LIKE '~%' ORDER BY u.name")->fetchAll();
        $ids = array_map(function ($x) { return (int) $x['id']; }, $execs);
        $stats = exec_stats($ids, $from, $to, $sf);
        $monthStats = exec_stats($ids, date('Y-m-01') . ' 00:00:00', day_end(), $sf);
        $out = [];
        foreach ($execs as $x) {
            $id = (int) $x['id'];
            $out[] = array_merge($stats[$id], [
                'id' => $id, 'name' => $x['name'], 'active' => (int) $x['active'], 'area' => (string) $x['area'], 'store_name' => $x['store_name'],
                'commission_pct' => ((int) $x['commission_bp']) / 100, 'month_target' => (int) $x['month_target'],
                'max_below_pct' => $x['max_below_bp'] === null ? null : ((int) $x['max_below_bp']) / 100,
                'month_total' => $monthStats[$id]['total'], 'last_seen' => $x['last_seen'],
                'online' => $x['last_seen'] && strtotime($x['last_seen']) > time() - 300,
            ]);
        }
        usort($out, function ($a, $b) {
            return $b['total'] <=> $a['total'] ?: strcmp($a['name'], $b['name']);
        });
        $p = [$from, $to];
        $deals = q("SELECT s.id AS sale_id, s.receipt_no, s.created_at, i.name, i.variant, i.qty, i.price, i.list_price, ex.name AS exec_name, c.name AS customer_name
                    FROM sale_items i JOIN sales s ON s.id = i.sale_id LEFT JOIN users ex ON ex.id = s.exec_id LEFT JOIN customers c ON c.id = s.customer_id
                    WHERE s.status = 'paid' AND i.list_price IS NOT NULL AND i.list_price > i.price AND s.created_at BETWEEN ? AND ?$sf
                    ORDER BY s.id DESC LIMIT 30", $p)->fetchAll();
        $fb = q("SELECT f.rating, f.comment, f.created_at, f.sale_id, ex.name AS exec_name, u.name AS by_name, c.name AS customer_name
                 FROM feedback f JOIN users u ON u.id = f.user_id LEFT JOIN users ex ON ex.id = f.exec_id LEFT JOIN customers c ON c.id = f.customer_id
                 WHERE f.created_at BETWEEN ? AND ? ORDER BY f.id DESC LIMIT 30", $p)->fetchAll();
        json_out(['execs' => $out, 'deals' => $deals, 'feedback' => $fb]);

    default:
        fail('Unknown request.', 404);
}
