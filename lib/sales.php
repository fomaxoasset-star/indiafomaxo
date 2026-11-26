<?php
// Sales: creating, paying, voiding and loading sales. Stock moves only when a sale is paid.

function stores_list($activeOnly = false)
{
    $rows = q('SELECT * FROM stores' . ($activeOnly ? ' WHERE active = 1' : '') . ' ORDER BY id')->fetchAll();
    return array_map(function ($r) {
        return ['id' => (int) $r['id'], 'name' => $r['name'], 'code' => store_code($r), 'address' => $r['address'], 'phone' => $r['phone'], 'active' => (int) $r['active']];
    }, $rows);
}

/** The store's short code in receipt numbers: the one set on Team → Stores, else the first 3 letters of its name. */
function store_code($store)
{
    $c = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($store['code'] ?? '')));
    if ($c === '') {
        $c = substr(strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($store['name'] ?? ''))), 0, 3);
    }
    return $c !== '' ? substr($c, 0, 6) : 'S' . (int) ($store['id'] ?? 0);
}

/** The next receipt number for a store, in order from 10000. Given only when the money is received (mark_paid), inside its transaction. */
function next_receipt_no($storeId)
{
    $storeId = (int) $storeId;
    q('UPDATE receipt_seq SET last = last + 1 WHERE store_id = ?', [$storeId]); // locks the counter until the sale is saved
    $n = (int) q1('SELECT last FROM receipt_seq WHERE store_id = ?', [$storeId])['last'];
    return 'FMXIN-' . store_code(q1('SELECT * FROM stores WHERE id = ?', [$storeId]) ?: ['id' => $storeId]) . '-' . $n;
}

/** Which store a request works on. Staff tied to a store always use their own store. */
function resolve_store($user, $requested)
{
    if ($user['role'] !== 'manager' && !empty($user['store_id'])) {
        return (int) $user['store_id'];
    }
    $id = (int) $requested;
    if ($id > 0 && q1('SELECT id FROM stores WHERE id = ? AND active = 1', [$id])) {
        return $id;
    }
    $first = q1('SELECT id FROM stores WHERE active = 1 ORDER BY id LIMIT 1');
    if (!$first) {
        fail('No store is set up. A manager can add one under Staff > Stores.');
    }
    return (int) $first['id'];
}

function store_stock($productId, $storeId)
{
    $r = q1('SELECT stock FROM product_stock WHERE product_id = ? AND store_id = ?', [$productId, $storeId]);
    return $r ? (int) $r['stock'] : 0;
}

function normalize_phone($p)
{
    $p = preg_replace('/[^0-9+]/', '', (string) $p);
    if ($p === '') {
        return '';
    }
    // India: 98xxx xxxxx / 098xxx xxxxx / 9198xxx xxxxx -> +9198xxxxxxxx
    if (preg_match('/^0?([6-9]\d{9})$/', $p, $m)) {
        $p = '+91' . $m[1];
    } elseif (preg_match('/^91([6-9]\d{9})$/', $p, $m)) {
        $p = '+91' . $m[1];
    } elseif (strpos($p, '00') === 0) {
        $p = '+' . substr($p, 2);
    }
    return $p;
}

function clean_email($e)
{
    $e = strtolower(trim((string) $e));
    return filter_var($e, FILTER_VALIDATE_EMAIL) ? mb_substr($e, 0, 120) : '';
}

/** A customer is found by mobile, or by email when there is no mobile. Name and email are updated when given. */
function find_or_create_customer($phone, $name, $email = '')
{
    $phone = normalize_phone($phone);
    $email = clean_email($email);
    $name = trim(preg_replace('/\s+/', ' ', mb_substr((string) $name, 0, 100)));
    if ($name !== '' && preg_match('/^[\p{Latin}\s\'\-.]+$/u', $name)) {
        $name = mb_strtoupper($name, 'UTF-8'); // aisha khan -> AISHA KHAN
    }
    if (strlen(preg_replace('/\D/', '', $phone)) < 7) {
        if ($email === '') {
            return null;
        }
        $phone = 'e:' . $email; // email-only customer
    }
    $c = q1('SELECT * FROM customers WHERE phone = ?', [$phone]);
    if (!$c && $email !== '' && strpos($phone, 'e:') === 0) {
        $c = q1('SELECT * FROM customers WHERE email = ? ORDER BY id LIMIT 1', [$email]);
    }
    if ($c) {
        if ($name !== '' && $name !== $c['name']) {
            q('UPDATE customers SET name = ? WHERE id = ?', [$name, $c['id']]);
        }
        if ($email !== '' && $email !== ($c['email'] ?? '')) {
            q('UPDATE customers SET email = ? WHERE id = ?', [$email, $c['id']]);
        }
        return (int) $c['id'];
    }
    return insert('customers', ['phone' => $phone, 'name' => $name, 'email' => $email, 'created_at' => now()]);
}

function valid_uuid($u)
{
    return is_string($u) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $u);
}

/**
 * Builds and saves a sale from the app's request.
 * $method: cash | upi | card | razorpay. Razorpay sales stay 'pending' until Razorpay confirms payment.
 */
function create_sale($user, $b, $method)
{
    $offline = !empty($b['offline']);
    $uuid = $b['uuid'] ?? '';
    if (!valid_uuid($uuid)) {
        $uuid = uuid4();
    }
    $existing = q1('SELECT id FROM sales WHERE uuid = ?', [$uuid]);
    if ($existing) {
        return (int) $existing['id']; // already saved (e.g. offline sync retried)
    }

    $items = $b['items'] ?? [];
    if (!is_array($items) || !$items) {
        fail('The cart is empty.');
    }
    $qtyById = [];
    $priceById = [];
    $dealById = []; // deal price agreed with the customer (sales executives and managers)
    $canDeal = in_array($user['role'], ['sales', 'manager'], true);
    $custom = []; // Custom item lines: name and price typed at the till, product_id 0, no stock
    foreach ($items as $it) {
        $pid = (int) ($it['product_id'] ?? 0);
        $qty = (int) ($it['qty'] ?? 0);
        if ($pid === 0 && isset($it['name'])) {
            $name = trim(preg_replace('/\s+/u', ' ', mb_substr((string) $it['name'], 0, 60)));
            $price = (int) ($it['price'] ?? 0);
            if ($name === '' || $price <= 0 || $price > 10000000 || $qty <= 0 || $qty > 999) {
                fail('A custom item needs a name and a price.');
            }
            $custom[] = ['product_id' => 0, 'name' => $name, 'variant' => '', 'price' => $price, 'qty' => $qty, 'was' => null, 'list_price' => null];
            continue;
        }
        if ($pid <= 0 || $qty <= 0 || $qty > 999) {
            fail('A cart line has a wrong quantity.');
        }
        $qtyById[$pid] = ($qtyById[$pid] ?? 0) + $qty;
        if (isset($it['price'])) {
            $priceById[$pid] = (int) $it['price'];
        }
        if (isset($it['deal_price']) && $it['deal_price'] !== '' && $it['deal_price'] !== null) {
            $dp = (int) $it['deal_price'];
            if ($dp < 0 || $dp > 10000000) {
                fail('The deal price is not right.');
            }
            $dealById[$pid] = $dp;
        }
    }
    $storeId = resolve_store($user, $b['store_id'] ?? 0);
    // Staff may only use a deal price that a sales executive or manager already saved for this client.
    if (!$canDeal && $dealById) {
        $saved = [];
        $cu = $b['customer'] ?? null;
        $cRow = is_array($cu) && !empty($cu['phone']) ? q1('SELECT id FROM customers WHERE phone = ?', [normalize_phone($cu['phone'])]) : null;
        if ($cRow) {
            foreach (q('SELECT product_id, price FROM client_prices WHERE customer_id = ?', [$cRow['id']])->fetchAll() as $r) {
                $saved[(int) $r['product_id']] = (int) $r['price'];
            }
        }
        foreach ($dealById as $pid => $dp) {
            if (!isset($saved[$pid]) || $saved[$pid] !== $dp) {
                fail('Only a sales executive or manager can set a deal price.');
            }
        }
    }
    $ids = array_keys($qtyById);
    $rows = $ids ? q('SELECT * FROM products WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids)->fetchAll() : [];
    $products = [];
    foreach ($rows as $r) {
        $products[(int) $r['id']] = $r;
    }

    $lines = [];
    foreach ($qtyById as $pid => $qty) {
        $p = $products[$pid] ?? null;
        if (!$p) {
            fail('A product in the cart no longer exists. Refresh and try again.');
        }
        if (!$offline) {
            if (!$p['active']) {
                fail($p['name'] . ' is switched off for sale.');
            }
            $have = store_stock($pid, $storeId);
            if ($have < $qty) {
                $left = max(0, $have);
                fail('Not enough stock: only ' . $left . ' left of ' . trim($p['name'] . ' ' . $p['variant']) . '.');
            }
        }
        // Offline sales keep the price the customer was actually charged.
        $price = ($offline && isset($priceById[$pid]) && $priceById[$pid] >= 0) ? $priceById[$pid] : (int) $p['price'];
        $was = (int) ($p['compare_at'] ?? 0);
        $list = null;
        if (isset($dealById[$pid]) && $dealById[$pid] !== (int) $p['price']) {
            $list = (int) $p['price'];
            $price = $dealById[$pid];
        }
        $lines[] = ['product_id' => $pid, 'name' => $p['name'], 'variant' => $p['variant'], 'price' => $price, 'qty' => $qty, 'was' => $was > $price ? $was : null, 'list_price' => $list,
            'com_kind' => (string) ($p['com_kind'] ?? ''), 'com_val' => (int) ($p['com_val'] ?? 0), 'max_below_bp' => $p['max_below_bp'] ?? null];
    }
    $lines = array_merge($lines, $custom);

    // How far below list price a sales executive may go (set by the owner/manager). Over it needs a manager's OK.
    $approvals = [];
    if ($user['role'] === 'sales' && !$offline) {
        require_once __DIR__ . '/execs.php';
        $cu = $b['customer'] ?? null;
        $cRow = is_array($cu) && !empty($cu['phone']) ? q1('SELECT id FROM customers WHERE phone = ?', [normalize_phone($cu['phone'])]) : null;
        foreach ($lines as $l) {
            if (empty($l['list_price']) || $l['price'] >= $l['list_price']) {
                continue;
            }
            if ($cRow && ($sv = q1('SELECT price FROM client_prices WHERE customer_id = ? AND product_id = ?', [$cRow['id'], $l['product_id']])) && (int) $sv['price'] === $l['price']) {
                continue; // the client's price that was already agreed (and allowed) before
            }
            $limit = below_limit_bp($user['id'], $l['product_id']);
            $below = (int) round(($l['list_price'] - $l['price']) * 10000 / $l['list_price']);
            if ($limit !== null && $below > $limit) {
                $ok = q1("SELECT id FROM price_requests WHERE user_id = ? AND product_id = ? AND price = ? AND status = 'approved' AND used = 0 AND created_at > ? ORDER BY id DESC LIMIT 1",
                    [$user['id'], $l['product_id'], $l['price'], date('Y-m-d H:i:s', time() - 3 * 86400)]);
                if (!$ok) {
                    fail(trim($l['name'] . ' ' . $l['variant']) . ' at ' . inr($l['price']) . ' is ' . round($below / 100, 1) . '% below list price. Your limit is ' . round($limit / 100, 1) . '%. Ask the manager to approve it.');
                }
                $approvals[] = (int) $ok['id'];
            }
        }
    }

    // Coupon code (store codes, and fomaxo.in codes when switched on). Checked again here; offline sales keep what the till showed.
    $coupon = null;
    $code = trim((string) ($b['coupon'] ?? ''));
    if ($code !== '') {
        require_once __DIR__ . '/coupons.php';
        if ($offline && is_array($b['coupon_info'] ?? null)) {
            $ci = $b['coupon_info'];
            $coupon = ['code' => mb_substr(strtoupper($code), 0, 30), 'kind' => in_array($ci['kind'] ?? '', ['pct', 'aed', 'free'], true) ? $ci['kind'] : 'aed',
                'amount' => (float) ($ci['amount'] ?? 0), 'min' => 0, 'label' => mb_substr((string) ($ci['label'] ?? ''), 0, 80), 'free' => null];
        } else {
            $cphone = is_array($b['customer'] ?? null) ? normalize_phone($b['customer']['phone'] ?? '') : '';
            $coupon = coupon_lookup($code, $cphone, $storeId);
        }
        if ($coupon['kind'] === 'free') {
            $fid = (int) ($coupon['free']['product_id'] ?? 0);
            if (!$fid && $offline) {
                $fid = (int) ($b['coupon_info']['free_product_id'] ?? 0);
            }
            $fp = $fid ? q1('SELECT * FROM products WHERE id = ?', [$fid]) : null;
            if (!$fp) {
                fail('The free gift for coupon ' . $coupon['code'] . ' is not in this store system.');
            }
            if (!$offline) {
                $need = 1 + ($qtyById[$fid] ?? 0);
                if (store_stock($fid, $storeId) < $need) {
                    fail('The free gift (' . trim($fp['name'] . ' ' . $fp['variant']) . ') is out of stock here.');
                }
            }
            $worth = (int) ($coupon['free']['worth'] ?? 0) ?: (int) $fp['price'];
            $lines[] = ['product_id' => $fid, 'name' => $fp['name'], 'variant' => $fp['variant'], 'price' => 0, 'qty' => 1, 'was' => $worth, 'free' => 1, 'list_price' => null];
        }
    }

    $discount = $b['discount'] ?? null;
    $t0 = calc_totals($lines, $discount);
    $couponFils = $coupon ? coupon_discount($coupon, $t0['subtotal'] - $t0['discount']) : 0;
    $t = calc_totals($lines, $discount, $couponFils);
    if ($user['role'] !== 'manager' && $t['discount'] > 0 && $t['subtotal'] > 0) {
        $pct = $t['discount'] * 100 / $t['subtotal'];
        if ($pct > (float) cfg('staff_max_discount', 10) + 0.001) {
            fail('Staff discounts are limited to ' . cfg('staff_max_discount', 10) . '%. Ask a manager.');
        }
    }
    if ($t['total'] <= 0 && $method === 'razorpay') {
        fail('Total must be more than zero.');
    }
    if ($method === 'razorpay' && $t['total'] < 100) {
        fail('Razorpay needs at least ₹1. Take cash for this sale.');
    }

    $cashGiven = null;
    $change = null;
    if ($method === 'cash') {
        $cashGiven = isset($b['cash_given']) && $b['cash_given'] !== '' ? to_fils($b['cash_given']) : $t['total'];
        if ($cashGiven < $t['total'] && !$offline) {
            fail('Cash received is less than the total.');
        }
        $change = max(0, $cashGiven - $t['total']);
    }

    // The sales executive who gets the credit (and commission): themselves when they ring it up, else the one picked at the till.
    $exec = null;
    if ($user['role'] === 'sales') {
        $exec = q1('SELECT id, commission_bp FROM users WHERE id = ?', [$user['id']]);
    } elseif (!empty($b['exec_id'])) {
        $exec = q1("SELECT id, commission_bp FROM users WHERE id = ? AND role = 'sales' AND username NOT LIKE '~%'", [(int) $b['exec_id']]);
    }
    $execId = $exec ? (int) $exec['id'] : null;
    $commission = 0;
    if ($exec) {
        // Each line: the product's own commission (a % or a fixed ₹ per item) if the owner set one, else the executive's %.
        // Percentages follow what the customer really paid (after bill discounts and coupons).
        $ratio = $t['subtotal'] > 0 ? $t['total'] / $t['subtotal'] : 0;
        foreach ($lines as $l) {
            if (!empty($l['free'])) {
                continue;
            }
            $lineTotal = $l['price'] * $l['qty'];
            $kind = $l['com_kind'] ?? '';
            if ($kind === 'amt') {
                $commission += (int) $l['com_val'] * $l['qty'];
            } elseif ($kind === 'pct') {
                $commission += $lineTotal * $ratio * (int) $l['com_val'] / 10000;
            } else {
                $commission += $lineTotal * $ratio * (int) $exec['commission_bp'] / 10000;
            }
        }
        $commission = (int) round($commission);
    }

    $createdAt = now();
    if ($offline && !empty($b['created_at']) && preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $b['created_at'])) {
        if (strtotime($b['created_at']) <= time() + 300) {
            $createdAt = $b['created_at'];
        }
    }

    $token = $b['receipt_token'] ?? '';
    if (!is_string($token) || !preg_match('/^[0-9a-f]{32}$/', $token)) {
        $token = bin2hex(random_bytes(16));
    }

    // The store's counter row exists before any transaction, so two first sales at once cannot clash.
    q((is_mysql() ? 'INSERT IGNORE' : 'INSERT OR IGNORE') . ' INTO receipt_seq (store_id, last) VALUES (?, 9999)', [(int) $storeId]);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $customerId = null;
        $cust = $b['customer'] ?? null;
        if (is_array($cust) && (!empty($cust['phone']) || !empty($cust['email']))) {
            $customerId = find_or_create_customer($cust['phone'] ?? '', $cust['name'] ?? '', $cust['email'] ?? '');
        }
        $saleId = insert('sales', [
            'uuid' => $uuid,
            'receipt_no' => 'NOT PAID', // the number comes when the money is received (mark_paid)
            'receipt_token' => $token,
            'user_id' => $user['id'],
            'exec_id' => $execId,
            'commission' => $commission,
            'store_id' => $storeId,
            'customer_id' => $customerId,
            'subtotal' => $t['subtotal'],
            'discount' => $t['discount'] + $t['coupon'],
            'coupon' => $coupon ? $coupon['code'] : '',
            'coupon_label' => $coupon ? $coupon['label'] : '',
            'coupon_disc' => $t['coupon'],
            'vat' => $t['vat'],
            'total' => $t['total'],
            'method' => $method,
            'status' => 'pending',
            'cash_given' => $cashGiven,
            'change_due' => $change,
            'note' => mb_substr((string) ($b['note'] ?? ''), 0, 255),
            'payment_ref' => mb_substr(trim((string) ($b['payment_ref'] ?? '')), 0, 64),
            'offline' => $offline ? 1 : 0,
            'created_at' => $createdAt,
        ]);
        foreach ($lines as $l) {
            insert('sale_items', [
                'sale_id' => $saleId,
                'product_id' => $l['product_id'],
                'name' => $l['name'],
                'variant' => $l['variant'],
                'price' => $l['price'],
                'qty' => $l['qty'],
                'line_total' => $l['price'] * $l['qty'],
                'was' => $l['was'],
                'free' => empty($l['free']) ? 0 : 1,
                'list_price' => $l['list_price'] ?? null,
            ]);
        }
        foreach ($approvals as $aid) {
            q('UPDATE price_requests SET used = 1 WHERE id = ?', [$aid]);
        }
        // A client's first sales executive becomes their own (a manager can change it on Clients).
        if ($customerId && $execId) {
            q('UPDATE customers SET exec_id = ? WHERE id = ? AND exec_id IS NULL', [$execId, $customerId]);
        }
        // Remember the client's agreed prices for next time.
        if ($customerId) {
            foreach ($lines as $l) {
                if (!empty($l['list_price']) && $l['product_id'] > 0 && empty($l['free'])) {
                    q('DELETE FROM client_prices WHERE customer_id = ? AND product_id = ?', [$customerId, $l['product_id']]);
                    insert('client_prices', ['customer_id' => $customerId, 'product_id' => $l['product_id'], 'price' => $l['price'], 'user_id' => $user['id'], 'updated_at' => now()]);
                }
            }
        }
        // A quotation turned into a sale.
        if (!empty($b['quote_id'])) {
            q("UPDATE quotes SET status = 'sold', sale_id = ? WHERE id = ? AND status = 'open'", [$saleId, (int) $b['quote_id']]);
        }
        if ($method !== 'razorpay') {
            mark_paid($saleId, $user['id'], $offline ? $createdAt : null);
        }
        $pdo->commit();
    } catch (PDOException $e) {
        $pdo->rollBack();
        $again = q1('SELECT id FROM sales WHERE uuid = ?', [$uuid]);
        if ($again) {
            return (int) $again['id'];
        }
        throw $e;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    return $saleId;
}

/**
 * Marks a pending sale paid, gives it the store's next receipt number and takes the items out of stock.
 * Safe to call twice. A Razorpay QR that is cancelled never gets here, so it uses no number.
 */
function mark_paid($saleId, $userId, $paidAt = null)
{
    $pdo = db();
    $own = !$pdo->inTransaction();
    if ($own) {
        $pdo->beginTransaction();
    }
    try {
        $done = mark_paid_tx($saleId, $userId, $paidAt);
        if ($own) {
            $pdo->commit();
        }
        return $done;
    } catch (Throwable $e) {
        if ($own) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function mark_paid_tx($saleId, $userId, $paidAt)
{
    $st = q("UPDATE sales SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'", [$paidAt ?: now(), $saleId]);
    if ($st->rowCount() !== 1) {
        return false;
    }
    $storeId = (int) q1('SELECT store_id FROM sales WHERE id = ?', [$saleId])['store_id'];
    q((is_mysql() ? 'INSERT IGNORE' : 'INSERT OR IGNORE') . ' INTO receipt_seq (store_id, last) VALUES (?, 9999)', [$storeId]);
    q('UPDATE sales SET receipt_no = ? WHERE id = ?', [next_receipt_no($storeId), $saleId]);
    $sale = q1('SELECT store_id, receipt_no, total, method, offline, user_id FROM sales WHERE id = ?', [$saleId]);
    $storeId = (int) $sale['store_id'];
    $mname = ['cash' => 'Cash', 'upi' => 'UPI', 'card' => 'Card machine', 'razorpay' => 'Razorpay QR'][$sale['method']] ?? $sale['method'];
    log_activity((int) $sale['user_id'], 'sale', 'Sold ' . inr((int) $sale['total']) . ' by ' . $mname . ($sale['offline'] ? ' (made offline)' : ''), $sale['receipt_no'], $storeId);
    $items = q('SELECT product_id, qty FROM sale_items WHERE sale_id = ? AND product_id > 0', [$saleId])->fetchAll();
    foreach ($items as $it) {
        move_stock((int) $it['product_id'], $storeId, $userId, -(int) $it['qty'], 'sale', '', $saleId);
    }
    return true;
}

function move_stock($productId, $storeId, $userId, $change, $reason, $note = '', $saleId = null)
{
    $st = q('UPDATE product_stock SET stock = stock + ? WHERE product_id = ? AND store_id = ?', [$change, $productId, $storeId]);
    if ($st->rowCount() === 0) {
        insert('product_stock', ['product_id' => $productId, 'store_id' => $storeId, 'stock' => $change]);
    }
    // products.stock keeps the total across all stores
    q('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?', [$change, now(), $productId]);
    $after = store_stock($productId, $storeId);
    insert('stock_moves', [
        'product_id' => $productId,
        'store_id' => $storeId,
        'user_id' => $userId,
        'qty_change' => $change,
        'stock_after' => $after,
        'reason' => $reason,
        'note' => mb_substr((string) $note, 0, 255),
        'sale_id' => $saleId,
        'created_at' => now(),
    ]);
    return $after;
}

/** Checks a pending Razorpay sale with Razorpay and updates it. Returns the sale status. */
function refresh_gateway_sale($sale, $userId)
{
    if ($sale['method'] !== 'razorpay' || $sale['status'] !== 'pending' || !$sale['gateway_id']) {
        return $sale['status'];
    }
    $r = rzp_status($sale['gateway_id']);
    $zs = $r['status'];
    if ($zs === 'completed') {
        $pdo = db();
        $pdo->beginTransaction();
        try {
            if ($r['ref'] !== '') {
                q("UPDATE sales SET payment_ref = ? WHERE id = ? AND status = 'pending'", [$r['ref'], $sale['id']]);
            }
            mark_paid((int) $sale['id'], $userId);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        return 'paid';
    }
    if ($zs === 'failed' || $zs === 'canceled') {
        q("UPDATE sales SET status = ? WHERE id = ? AND status = 'pending'", [$zs === 'failed' ? 'failed' : 'cancelled', $sale['id']]);
        return $zs === 'failed' ? 'failed' : 'cancelled';
    }
    return 'pending';
}

function load_sale($where, $param)
{
    $s = q1(
        "SELECT s.*, u.name AS staff_name, ex.name AS exec_name, c.phone AS customer_phone, c.name AS customer_name, c.email AS customer_email,
                st.name AS store_name, st.address AS store_address, st.phone AS store_phone
         FROM sales s JOIN users u ON u.id = s.user_id LEFT JOIN users ex ON ex.id = s.exec_id LEFT JOIN customers c ON c.id = s.customer_id
         LEFT JOIN stores st ON st.id = s.store_id
         WHERE s.$where = ?",
        [$param]
    );
    if (!$s) {
        return null;
    }
    $s['items'] = q('SELECT i.product_id, i.name, i.variant, i.price, i.qty, i.line_total, i.was, i.free, i.list_price, p.family
                     FROM sale_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.sale_id = ? ORDER BY i.id', [$s['id']])->fetchAll();
    $s['coupon_disc'] = (int) ($s['coupon_disc'] ?? 0);
    foreach (['id', 'user_id', 'exec_id', 'commission', 'store_id', 'customer_id', 'subtotal', 'discount', 'vat', 'total', 'cash_given', 'change_due', 'offline'] as $k) {
        if ($s[$k] !== null) {
            $s[$k] = (int) $s[$k];
        }
    }
    foreach ($s['items'] as &$it) {
        foreach (['product_id', 'price', 'qty', 'line_total'] as $k) {
            $it[$k] = (int) $it[$k];
        }
        $it['was'] = $it['was'] === null ? null : (int) $it['was'];
        $it['free'] = (int) ($it['free'] ?? 0);
        $it['list_price'] = isset($it['list_price']) && $it['list_price'] !== null ? (int) $it['list_price'] : null;
        $it['family'] = (string) ($it['family'] ?? '');
    }
    unset($s['gateway_id']);
    $fb = q1('SELECT rating, comment FROM feedback WHERE sale_id = ? ORDER BY id DESC LIMIT 1', [$s['id']]);
    $s['feedback'] = $fb ? ['rating' => (int) $fb['rating'], 'comment' => $fb['comment']] : null;
    if (strpos((string) $s['customer_phone'], 'e:') === 0) {
        $s['customer_phone'] = '';
    }
    $s['receipt_url'] = cfg('base_url') . '/receipt.php?t=' . $s['receipt_token'];
    if ($s['customer_id']) {
        $spend = customer_year_spend($s['customer_id']);
        $s['customer_tier'] = tier_for($spend);
        $s['customer_year_spend'] = $spend;
    }
    return $s;
}

/**
 * Start fresh: every store sale is deleted (after a JSON backup next to public_html) and receipt numbers
 * start again at 10000. With $restock the stock those sales took goes back. Products, stock counts,
 * customers, staff, stores and settings stay. Nothing on fomaxo.in is touched. Used by Settings and cli-sales-reset.php.
 */
function sales_reset($me, $restock)
{
    if (q1("SELECT id FROM sales WHERE status = 'pending' AND created_at > ? LIMIT 1", [date('Y-m-d H:i:s', time() - 900)])) {
        fail('A Razorpay payment is waiting right now. Finish or cancel it first, then try again.');
    }
    // Older unpaid Razorpay QR codes were left behind: close them so nobody can pay a deleted sale.
    foreach (q("SELECT gateway_id FROM sales WHERE status = 'pending' AND gateway_id IS NOT NULL AND gateway_id <> ''")->fetchAll() as $p) {
        rzp_close($p['gateway_id']);
    }
    $backup = [
        'made_at' => now(), 'by' => $me['name'],
        'sales' => q('SELECT * FROM sales')->fetchAll(),
        'sale_items' => q('SELECT * FROM sale_items')->fetchAll(),
        'stock_moves' => q('SELECT * FROM stock_moves WHERE sale_id IS NOT NULL')->fetchAll(),
        'activity' => q("SELECT * FROM activity WHERE action IN ('sale', 'void', 'razorpay', 'cancel')")->fetchAll(),
        'receipt_seq' => q('SELECT * FROM receipt_seq')->fetchAll(),
    ];
    $file = dirname(__DIR__, 2) . '/fomaxo-pos-in-sales-backup-' . date('Ymd-His') . '.json';
    if (@file_put_contents($file, json_encode($backup, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) === false) {
        fail('Could not save the backup, so nothing was deleted.', 500);
    }
    @chmod($file, 0600);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($restock) {
            // Undo what the sales (and their voids) did to stock, without new history lines.
            $net = q('SELECT product_id, store_id, SUM(qty_change) AS n FROM stock_moves WHERE sale_id IS NOT NULL GROUP BY product_id, store_id')->fetchAll();
            foreach ($net as $r) {
                $n = -(int) $r['n'];
                if ($n !== 0) {
                    q('UPDATE product_stock SET stock = stock + ? WHERE product_id = ? AND store_id = ?', [$n, $r['product_id'], $r['store_id']]);
                    q('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?', [$n, now(), $r['product_id']]);
                }
            }
        }
        q('DELETE FROM stock_moves WHERE sale_id IS NOT NULL');
        q('DELETE FROM sale_items');
        $count = (int) q1('SELECT COUNT(*) AS n FROM sales')['n'];
        q('DELETE FROM sales');
        q("DELETE FROM activity WHERE action IN ('sale', 'void', 'razorpay', 'cancel')");
        q('DELETE FROM receipt_seq');
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    log_activity($me, 'reset', 'Started fresh: deleted ' . $count . ' sale' . ($count === 1 ? '' : 's') . ($restock ? ', sold items back in stock' : '') . '. Backup: ' . basename($file));
    return ['deleted' => $count, 'backup' => basename($file)];
}

/** Start fresh, the rest: clears the activity log, stock history and/or customers after a JSON backup. Returns the backup name. */
function history_reset($me, $activity, $moves, $customers)
{
    if (!$activity && !$moves && !$customers) {
        return null;
    }
    $backup = ['made_at' => now(), 'by' => $me['name']];
    if ($moves) {
        $backup['stock_moves'] = q('SELECT * FROM stock_moves')->fetchAll();
    }
    if ($activity) {
        $backup['activity'] = q('SELECT * FROM activity')->fetchAll();
    }
    if ($customers) {
        $backup['customers'] = q('SELECT * FROM customers')->fetchAll();
    }
    $file = dirname(__DIR__, 2) . '/fomaxo-pos-in-history-backup-' . date('Ymd-His') . '.json';
    if (@file_put_contents($file, json_encode($backup, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) === false) {
        fail('Sales were cleared, but the backup of the rest could not be saved, so it was kept.', 500);
    }
    @chmod($file, 0600);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($moves) {
            q('DELETE FROM stock_moves');
        }
        if ($activity) {
            q('DELETE FROM activity');
        }
        if ($customers) {
            q('DELETE FROM customers');
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    return basename($file);
}
