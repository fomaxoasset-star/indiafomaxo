<?php
// Sales executives: their clients and areas, follow-up calls, customer feedback, commission and targets.
// Role 'sales' works like staff at the till, and also: every sale they make is credited to them, they may set a
// deal price (the price agreed with the client, remembered for that client), and they see My day and their clients.

function is_exec($u)
{
    return ($u['role'] ?? '') === 'sales';
}

function role_label($role)
{
    return ['manager' => 'Manager', 'sales' => 'Sales executive'][$role] ?? 'Staff';
}

/** Active sales executives, for the till's "Sold by" and the manager's pickers. */
function execs_list()
{
    $rows = q("SELECT id, name, store_id, area, commission_bp, month_target FROM users
               WHERE role = 'sales' AND active = 1 AND username NOT LIKE '~%' ORDER BY name")->fetchAll();
    return array_map(function ($r) {
        return ['id' => (int) $r['id'], 'name' => $r['name'], 'store_id' => $r['store_id'] === null ? null : (int) $r['store_id'],
            'area' => (string) $r['area'], 'commission_pct' => ((int) $r['commission_bp']) / 100, 'month_target' => (int) $r['month_target']];
    }, $rows);
}

function day_start($d = null)
{
    return ($d ?: date('Y-m-d')) . ' 00:00:00';
}

function day_end($d = null)
{
    return ($d ?: date('Y-m-d')) . ' 23:59:59';
}

function clean_date($d, $fallback = null)
{
    $d = (string) $d;
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? $d : ($fallback ?: date('Y-m-d'));
}

/** Follow-up rows with the client's details. */
function followups_out($rows)
{
    $today = date('Y-m-d');
    return array_map(function ($r) use ($today) {
        $due = substr((string) $r['due'], 0, 10);
        $phone = (string) ($r['c_phone'] ?? '') !== '' && strpos((string) $r['c_phone'], 'e:') !== 0 ? $r['c_phone'] : $r['phone'];
        return [
            'id' => (int) $r['id'], 'owner_id' => (int) $r['owner_id'], 'owner_name' => $r['owner_name'] ?? '',
            'customer_id' => $r['customer_id'] === null ? null : (int) $r['customer_id'],
            'name' => (string) (($r['c_name'] ?? '') !== '' ? $r['c_name'] : $r['name']), 'phone' => (string) $phone,
            'area' => (string) ($r['c_area'] ?? ''),
            'sale_id' => $r['sale_id'] === null ? null : (int) $r['sale_id'],
            'due' => $due, 'overdue' => $r['status'] === 'open' && $due < $today, 'today' => $due === $today,
            'reason' => $r['reason'], 'status' => $r['status'], 'tries' => (int) $r['tries'], 'outcome' => $r['outcome'],
            'created_at' => $r['created_at'], 'closed_at' => $r['closed_at'],
        ];
    }, $rows);
}

function followups_query($where, $params, $order = 'f.due, f.id', $limit = 300)
{
    return followups_out(q("SELECT f.*, u.name AS owner_name, c.name AS c_name, c.phone AS c_phone, c.area AS c_area
        FROM followups f JOIN users u ON u.id = f.owner_id LEFT JOIN customers c ON c.id = f.customer_id
        WHERE $where ORDER BY $order LIMIT " . (int) $limit, $params)->fetchAll());
}

/** Exec numbers for a date range: sales, commission, deals below list price, feedback, calls. */
function exec_stats($execIds, $from, $to, $storeFilter = '')
{
    $out = [];
    foreach ($execIds as $id) {
        $out[$id] = ['sales' => 0, 'total' => 0, 'commission' => 0, 'deals' => 0, 'deal_off' => 0, 'rating' => null, 'ratings' => 0,
            'calls_done' => 0, 'calls_open' => 0, 'calls_overdue' => 0, 'lost' => 0, 'clients' => 0];
    }
    if (!$execIds) {
        return $out;
    }
    $in = implode(',', array_map('intval', $execIds));
    $p = [$from, $to];
    foreach (q("SELECT s.exec_id, COUNT(*) AS n, SUM(s.total) AS total, SUM(s.commission) AS com FROM sales s
                WHERE s.status = 'paid' AND s.exec_id IN ($in) AND s.created_at BETWEEN ? AND ?$storeFilter GROUP BY s.exec_id", $p)->fetchAll() as $r) {
        $out[(int) $r['exec_id']]['sales'] = (int) $r['n'];
        $out[(int) $r['exec_id']]['total'] = (int) $r['total'];
        $out[(int) $r['exec_id']]['commission'] = (int) $r['com'];
    }
    foreach (q("SELECT s.exec_id, COUNT(*) AS n, SUM((i.list_price - i.price) * i.qty) AS off FROM sale_items i JOIN sales s ON s.id = i.sale_id
                WHERE s.status = 'paid' AND s.exec_id IN ($in) AND i.list_price IS NOT NULL AND i.list_price > i.price
                AND s.created_at BETWEEN ? AND ?$storeFilter GROUP BY s.exec_id", $p)->fetchAll() as $r) {
        $out[(int) $r['exec_id']]['deals'] = (int) $r['n'];
        $out[(int) $r['exec_id']]['deal_off'] = (int) $r['off'];
    }
    foreach (q("SELECT exec_id, AVG(rating) AS a, COUNT(*) AS n FROM feedback WHERE exec_id IN ($in) AND created_at BETWEEN ? AND ? GROUP BY exec_id", $p)->fetchAll() as $r) {
        $out[(int) $r['exec_id']]['rating'] = round((float) $r['a'], 1);
        $out[(int) $r['exec_id']]['ratings'] = (int) $r['n'];
    }
    foreach (q("SELECT owner_id, status, COUNT(*) AS n FROM followups WHERE owner_id IN ($in) AND status <> 'open' AND closed_at BETWEEN ? AND ? GROUP BY owner_id, status", $p)->fetchAll() as $r) {
        $out[(int) $r['owner_id']][$r['status'] === 'done' ? 'calls_done' : 'lost'] += (int) $r['n'];
    }
    foreach (q("SELECT owner_id, COUNT(*) AS n, SUM(CASE WHEN due < ? THEN 1 ELSE 0 END) AS late FROM followups
                WHERE owner_id IN ($in) AND status = 'open' AND due <= ? GROUP BY owner_id", [day_start(), day_end()])->fetchAll() as $r) {
        $out[(int) $r['owner_id']]['calls_open'] = (int) $r['n'];
        $out[(int) $r['owner_id']]['calls_overdue'] = (int) $r['late'];
    }
    foreach (q("SELECT exec_id, COUNT(*) AS n FROM customers WHERE exec_id IN ($in) GROUP BY exec_id")->fetchAll() as $r) {
        $out[(int) $r['exec_id']]['clients'] = (int) $r['n'];
    }
    return $out;
}

/** The sales executive's home screen. */
function my_day($uid)
{
    $u = q1('SELECT id, name, role, area, commission_bp, month_target FROM users WHERE id = ?', [$uid]);
    if (!$u) {
        fail('Not found.', 404);
    }
    $monthFrom = date('Y-m-01') . ' 00:00:00';
    $today = exec_stats([$uid], day_start(), day_end())[$uid];
    $month = exec_stats([$uid], $monthFrom, day_end())[$uid];
    $daysLeft = (int) date('t') - (int) date('j') + 1;
    return [
        'user' => ['id' => (int) $u['id'], 'name' => $u['name'], 'role' => $u['role'], 'area' => (string) $u['area'],
            'commission_pct' => ((int) $u['commission_bp']) / 100, 'month_target' => (int) $u['month_target']],
        'today' => $today,
        'month' => $month,
        'days_left' => $daysLeft,
        'calls' => followups_query("f.owner_id = ? AND f.status = 'open' AND f.due <= ?", [$uid, day_end()], 'f.due, f.id', 50),
        'next_calls' => (int) q1("SELECT COUNT(*) AS n FROM followups WHERE owner_id = ? AND status = 'open' AND due > ?", [$uid, day_end()])['n'],
        'recent' => q("SELECT s.id, s.receipt_no, s.total, s.commission, s.created_at, c.name AS customer_name FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
                       WHERE s.status = 'paid' AND s.exec_id = ? ORDER BY s.id DESC LIMIT 5", [$uid])->fetchAll(),
    ];
}

/** Who may see / change a client: managers all, sales executives their own (or unassigned ones they open by phone at the till). */
function client_visible($u, $c)
{
    if ($u['role'] === 'manager' || !is_exec($u)) {
        return true;
    }
    return $c['exec_id'] === null || (int) $c['exec_id'] === (int) $u['id'];
}

function client_out($c)
{
    return [
        'id' => (int) $c['id'], 'name' => (string) $c['name'],
        'phone' => strpos((string) $c['phone'], 'e:') === 0 ? '' : (string) $c['phone'],
        'email' => (string) ($c['email'] ?? ''), 'area' => (string) ($c['area'] ?? ''),
        'exec_id' => $c['exec_id'] === null ? null : (int) $c['exec_id'], 'exec_name' => (string) ($c['exec_name'] ?? ''),
        'last_sale' => $c['last_sale'] ?? null, 'visits' => (int) ($c['visits'] ?? 0), 'spend' => (int) ($c['spend'] ?? 0),
        'calls' => (int) ($c['calls'] ?? 0), 'prices' => (int) ($c['prices'] ?? 0),
    ];
}

function clients_list($u, $search, $execFilter, $areaFilter)
{
    $where = ['1 = 1'];
    $p = [];
    if (is_exec($u)) {
        $where[] = 'c.exec_id = ?';
        $p[] = $u['id'];
    } elseif ($execFilter === 'none') {
        $where[] = 'c.exec_id IS NULL';
    } elseif ((int) $execFilter > 0) {
        $where[] = 'c.exec_id = ?';
        $p[] = (int) $execFilter;
    }
    if ($areaFilter !== '') {
        $where[] = 'c.area = ?';
        $p[] = $areaFilter;
    }
    if ($search !== '') {
        $where[] = '(c.name LIKE ? OR c.phone LIKE ? OR c.area LIKE ?)';
        $like = '%' . $search . '%';
        $digits = preg_replace('/\D/', '', $search);
        array_push($p, $like, $digits !== '' ? '%' . $digits . '%' : $like, $like);
    }
    $rows = q("SELECT c.*, ex.name AS exec_name,
                  (SELECT MAX(s.created_at) FROM sales s WHERE s.customer_id = c.id AND s.status = 'paid') AS last_sale,
                  (SELECT COUNT(*) FROM sales s WHERE s.customer_id = c.id AND s.status = 'paid') AS visits,
                  (SELECT COALESCE(SUM(s.total), 0) FROM sales s WHERE s.customer_id = c.id AND s.status = 'paid') AS spend,
                  (SELECT COUNT(*) FROM followups f WHERE f.customer_id = c.id AND f.status = 'open') AS calls,
                  (SELECT COUNT(*) FROM client_prices cp WHERE cp.customer_id = c.id) AS prices
               FROM customers c LEFT JOIN users ex ON ex.id = c.exec_id
               WHERE " . implode(' AND ', $where) . ' ORDER BY c.name = \'\', c.name, c.id DESC LIMIT 400', $p)->fetchAll();
    return array_map('client_out', $rows);
}

function client_prices_for($customerId)
{
    return array_map(function ($r) {
        return ['product_id' => (int) $r['product_id'], 'price' => (int) $r['price'], 'list' => (int) $r['list'],
            'name' => $r['name'], 'variant' => $r['variant'], 'by' => $r['by_name'], 'updated_at' => $r['updated_at']];
    }, q('SELECT cp.product_id, cp.price, cp.updated_at, p.price AS list, p.name, p.variant, u.name AS by_name
          FROM client_prices cp JOIN products p ON p.id = cp.product_id LEFT JOIN users u ON u.id = cp.user_id
          WHERE cp.customer_id = ? ORDER BY p.name, p.variant', [$customerId])->fetchAll());
}

function client_get($u, $id)
{
    $c = q1('SELECT c.*, ex.name AS exec_name FROM customers c LEFT JOIN users ex ON ex.id = c.exec_id WHERE c.id = ?', [$id]);
    if (!$c || !client_visible($u, $c)) {
        fail('Client not found.', 404);
    }
    $out = client_out($c);
    $out['prices_list'] = client_prices_for($id);
    $out['sales'] = q("SELECT s.id, s.receipt_no, s.total, s.created_at, ex.name AS exec_name FROM sales s LEFT JOIN users ex ON ex.id = s.exec_id
                       WHERE s.customer_id = ? AND s.status = 'paid' ORDER BY s.id DESC LIMIT 8", [$id])->fetchAll();
    $out['calls_list'] = followups_query('f.customer_id = ?', [$id], "f.status = 'open' DESC, f.due DESC", 20);
    $out['feedback'] = q('SELECT f.rating, f.comment, f.created_at, u.name AS by_name FROM feedback f JOIN users u ON u.id = f.user_id
                          WHERE f.customer_id = ? ORDER BY f.id DESC LIMIT 8', [$id])->fetchAll();
    return $out;
}

/** The most (in basis points) a sales executive may go below list price on a product: the stricter of the
 *  executive's limit and the product's limit. null = no limit set by the owner. */
function below_limit_bp($userId, $productId)
{
    $u = q1('SELECT max_below_bp FROM users WHERE id = ?', [$userId]);
    $p = $productId ? q1('SELECT max_below_bp FROM products WHERE id = ?', [$productId]) : null;
    $vals = array_filter([$u['max_below_bp'] ?? null, $p['max_below_bp'] ?? null], function ($v) { return $v !== null; });
    return $vals ? (int) min($vals) : null;
}

function pct_to_bp($v)
{
    $v = trim(str_replace(['%', ','], '', (string) $v));
    if ($v === '') {
        return null;
    }
    return max(0, min(10000, (int) round((float) $v * 100)));
}

function price_requests_out($rows)
{
    return array_map(function ($r) {
        return ['id' => (int) $r['id'], 'user_id' => (int) $r['user_id'], 'user_name' => $r['user_name'] ?? '', 'product_id' => (int) $r['product_id'],
            'product' => trim(($r['p_name'] ?? '') . ' ' . ($r['p_variant'] ?? '')), 'customer_name' => $r['customer_name'], 'customer_phone' => $r['customer_phone'],
            'list_price' => (int) $r['list_price'], 'price' => (int) $r['price'], 'note' => $r['note'], 'status' => $r['status'],
            'decided_by' => $r['decider'] ?? '', 'created_at' => $r['created_at']];
    }, $rows);
}

function price_requests_query($where, $p)
{
    return price_requests_out(q("SELECT r.*, u.name AS user_name, d.name AS decider, pr.name AS p_name, pr.variant AS p_variant
        FROM price_requests r JOIN users u ON u.id = r.user_id LEFT JOIN users d ON d.id = r.decided_by LEFT JOIN products pr ON pr.id = r.product_id
        WHERE $where ORDER BY r.id DESC LIMIT 50", $p)->fetchAll());
}

// ---- chat between a sales executive and the managers
function chat_query($execId, $afterId = 0, $limit = 200)
{
    $rows = q('SELECT m.*, u.name AS from_name, u.role AS from_role, c.name AS c_name, c.phone AS c_phone,
            s.receipt_no AS s_no, s.total AS s_total, s.customer_id AS s_cid, sc.name AS s_cname
        FROM chat_messages m
        LEFT JOIN users u ON u.id = m.from_id
        LEFT JOIN customers c ON c.id = m.customer_id
        LEFT JOIN sales s ON s.id = m.sale_id
        LEFT JOIN customers sc ON sc.id = s.customer_id
        WHERE m.exec_id = ? AND m.id > ? ORDER BY m.id DESC LIMIT ' . (int) $limit, [(int) $execId, (int) $afterId])->fetchAll();
    $out = [];
    foreach (array_reverse($rows) as $r) {
        $out[] = [
            'id' => (int) $r['id'], 'from_id' => (int) $r['from_id'], 'from_name' => (string) $r['from_name'],
            'from_manager' => $r['from_role'] === 'manager', 'body' => (string) $r['body'], 'created_at' => $r['created_at'],
            'customer' => $r['customer_id'] ? ['id' => (int) $r['customer_id'], 'name' => (string) $r['c_name'],
                'phone' => strpos((string) $r['c_phone'], 'e:') === 0 ? '' : (string) $r['c_phone']] : null,
            'sale' => $r['sale_id'] && $r['s_no'] !== null ? ['id' => (int) $r['sale_id'], 'receipt_no' => (string) $r['s_no'],
                'total' => (int) $r['s_total'], 'customer_name' => (string) $r['s_cname']] : null,
            'seen' => (int) $r['read_exec'] === 1 && (int) $r['read_mgr'] === 1,
        ];
    }
    return $out;
}

function chat_unread($u)
{
    if ($u['role'] === 'manager') {
        return (int) q1('SELECT COUNT(*) AS n FROM chat_messages WHERE read_mgr = 0')['n'];
    }
    return (int) q1('SELECT COUNT(*) AS n FROM chat_messages WHERE exec_id = ? AND read_exec = 0', [(int) $u['id']])['n'];
}

