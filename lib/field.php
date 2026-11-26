<?php
// Field sales tools for sales executives and managers: visit check-in, leads, quotations,
// money owed by clients (collections), the monthly commission payout sheet and the evening summary.
// Called from api.php for every action that starts with "f_".

function field_user()
{
    $u = require_user();
    if ($u['role'] !== 'manager' && !is_exec($u)) {
        fail('This is for sales executives and managers.', 403);
    }
    return $u;
}

/** SQL filter: an executive sees their own rows, a manager everything (or one executive with &exec=). */
function field_scope($u, $col, &$params)
{
    if ($u['role'] === 'manager') {
        $ex = (int) ($_GET['exec'] ?? 0);
        if ($ex) {
            $params[] = $ex;
            return " AND $col = ?";
        }
        return '';
    }
    $params[] = (int) $u['id'];
    return " AND $col = ?";
}

function field_exec_for($u, $b)
{
    if ($u['role'] === 'manager') {
        $ex = (int) ($b['exec_id'] ?? 0);
        if ($ex && !q1("SELECT id FROM users WHERE id = ? AND role = 'sales'", [$ex])) {
            fail('Pick a sales executive.');
        }
        return $ex ?: null;
    }
    return (int) $u['id'];
}

function field_phone($p)
{
    return strpos((string) $p, 'e:') === 0 ? '' : (string) $p;
}

function field_ymd($s, $default)
{
    $s = (string) $s;
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) ? $s : $default;
}

// ---------------- visits
function visits_list($u, $from, $to, $limit = 300)
{
    $p = [$from, $to];
    $w = field_scope($u, 'v.user_id', $p);
    $rows = q("SELECT v.*, u.name AS user_name, c.name AS c_name, c.phone AS c_phone, c.area AS c_area, l.name AS l_name, l.area AS l_area
        FROM visits v JOIN users u ON u.id = v.user_id LEFT JOIN customers c ON c.id = v.customer_id LEFT JOIN leads l ON l.id = v.lead_id
        WHERE v.created_at BETWEEN ? AND ?$w ORDER BY v.id DESC LIMIT " . (int) $limit, $p)->fetchAll();
    return array_map(function ($r) {
        return ['id' => (int) $r['id'], 'user_id' => (int) $r['user_id'], 'user_name' => $r['user_name'],
            'customer_id' => $r['customer_id'] ? (int) $r['customer_id'] : null, 'lead_id' => $r['lead_id'] ? (int) $r['lead_id'] : null,
            'name' => $r['c_name'] ?: ($r['l_name'] ?: $r['name']), 'phone' => field_phone($r['c_phone'] ?? ''), 'area' => (string) ($r['c_area'] ?: $r['l_area']),
            'lat' => $r['lat'] === null ? null : (float) $r['lat'], 'lng' => $r['lng'] === null ? null : (float) $r['lng'], 'acc' => $r['acc'] === null ? null : (int) $r['acc'],
            'note' => $r['note'], 'created_at' => $r['created_at']];
    }, $rows);
}

// ---------------- leads
function lead_out($r)
{
    return ['id' => (int) $r['id'], 'name' => $r['name'], 'phone' => $r['phone'], 'area' => $r['area'], 'source' => $r['source'], 'note' => $r['note'],
        'status' => $r['status'], 'exec_id' => $r['exec_id'] === null ? null : (int) $r['exec_id'], 'exec_name' => (string) ($r['exec_name'] ?? ''),
        'customer_id' => $r['customer_id'] === null ? null : (int) $r['customer_id'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at']];
}

function lead_get($u, $id)
{
    $r = q1('SELECT l.*, u.name AS exec_name FROM leads l LEFT JOIN users u ON u.id = l.exec_id WHERE l.id = ?', [(int) $id]);
    if (!$r || ($u['role'] !== 'manager' && (int) $r['exec_id'] !== (int) $u['id'])) {
        fail('Lead not found.', 404);
    }
    return $r;
}

// ---------------- quotes
function quote_out($r)
{
    return ['id' => (int) $r['id'], 'quote_no' => $r['quote_no'], 'user_id' => (int) $r['user_id'], 'exec_id' => $r['exec_id'] === null ? null : (int) $r['exec_id'],
        'exec_name' => (string) ($r['exec_name'] ?? ''), 'customer_id' => $r['customer_id'] === null ? null : (int) $r['customer_id'],
        'name' => $r['name'], 'phone' => $r['phone'], 'items' => json_decode($r['items'], true) ?: [], 'subtotal' => (int) $r['subtotal'],
        'discount' => (int) $r['discount'], 'vat' => (int) $r['vat'], 'total' => (int) $r['total'], 'note' => $r['note'], 'valid_until' => $r['valid_until'],
        'status' => $r['status'] === 'open' && $r['valid_until'] !== '' && $r['valid_until'] < date('Y-m-d') ? 'expired' : $r['status'],
        'sale_id' => $r['sale_id'] === null ? null : (int) $r['sale_id'], 'receipt_no' => (string) ($r['receipt_no'] ?? ''), 'created_at' => $r['created_at'],
        'url' => ($r['token'] ?? '') !== '' ? cfg('base_url') . '/quote.php?t=' . $r['token'] : '', 'token' => (string) ($r['token'] ?? '')];
}

function quote_get($u, $id)
{
    $r = q1('SELECT qt.*, u.name AS exec_name, s.receipt_no FROM quotes qt LEFT JOIN users u ON u.id = qt.exec_id LEFT JOIN sales s ON s.id = qt.sale_id WHERE qt.id = ?', [(int) $id]);
    if (!$r || ($u['role'] !== 'manager' && (int) $r['exec_id'] !== (int) $u['id'] && (int) $r['user_id'] !== (int) $u['id'])) {
        fail('Quotation not found.', 404);
    }
    return $r;
}

/** Called by create_sale (inside its transaction) when a quotation becomes a sale. */
function quote_mark_sold($quoteId, $saleId)
{
    q("UPDATE quotes SET status = 'sold', sale_id = ? WHERE id = ? AND status = 'open'", [(int) $saleId, (int) $quoteId]);
}

// ---------------- money owed
function due_out($r)
{
    return ['id' => (int) $r['id'], 'customer_id' => (int) $r['customer_id'], 'name' => (string) $r['c_name'], 'phone' => field_phone($r['c_phone']),
        'area' => (string) ($r['c_area'] ?? ''), 'exec_id' => $r['exec_id'] === null ? null : (int) $r['exec_id'], 'exec_name' => (string) ($r['exec_name'] ?? ''),
        'sale_id' => $r['sale_id'] === null ? null : (int) $r['sale_id'], 'receipt_no' => (string) ($r['receipt_no'] ?? ''),
        'amount' => (int) $r['amount'], 'paid' => (int) $r['paid'], 'left' => (int) $r['amount'] - (int) $r['paid'], 'due_date' => $r['due_date'],
        'note' => $r['note'], 'status' => $r['status'], 'reminded' => (int) $r['reminded'], 'reminded_at' => $r['reminded_at'],
        'created_at' => $r['created_at'], 'closed_at' => $r['closed_at']];
}

function dues_query($where, $params, $order = 'd.due_date, d.id', $limit = 300)
{
    return array_map('due_out', q("SELECT d.*, c.name AS c_name, c.phone AS c_phone, c.area AS c_area, u.name AS exec_name, s.receipt_no
        FROM dues d JOIN customers c ON c.id = d.customer_id LEFT JOIN users u ON u.id = d.exec_id LEFT JOIN sales s ON s.id = d.sale_id
        WHERE $where ORDER BY $order LIMIT " . (int) $limit, $params)->fetchAll());
}

function due_get($u, $id)
{
    $r = q1('SELECT * FROM dues WHERE id = ?', [(int) $id]);
    if (!$r || ($u['role'] !== 'manager' && (int) $r['exec_id'] !== (int) $u['id'])) {
        fail('Not found.', 404);
    }
    return $r;
}

// ---------------- commission payout sheet
function payout_rows($month, $onlyUser = 0)
{
    $from = $month . '-01 00:00:00';
    $to = date('Y-m-t', strtotime($month . '-01')) . ' 23:59:59';
    $execs = execs_list();
    if ($onlyUser) {
        $execs = array_values(array_filter($execs, function ($x) use ($onlyUser) { return $x['id'] === $onlyUser; }));
    }
    $ids = array_column($execs, 'id');
    $stats = $ids ? exec_stats($ids, $from, $to) : [];
    require_once __DIR__ . '/extras.php';
    $exp = expenses_for_month($month);
    $rows = [];
    foreach ($execs as $x) {
        $p = q1('SELECT cp.*, u.name AS by_name FROM commission_payouts cp LEFT JOIN users u ON u.id = cp.paid_by WHERE cp.user_id = ? AND cp.month = ?', [$x['id'], $month]);
        $st = $stats[$x['id']] ?? ['sales' => 0, 'total' => 0, 'commission' => 0];
        $rows[] = ['user_id' => $x['id'], 'name' => $x['name'], 'commission_pct' => $x['commission_pct'], 'sales' => $st['sales'], 'total' => $st['total'],
            'commission' => $st['commission'], 'paid' => $p ? (int) $p['amount'] : 0, 'paid_at' => $p['paid_at'] ?? null, 'paid_by' => $p['by_name'] ?? '',
            'paid_note' => $p['note'] ?? '', 'is_paid' => (bool) $p,
            'expenses' => $exp[$x['id']]['total'] ?? 0, 'expense_count' => $exp[$x['id']]['count'] ?? 0,
            'to_pay' => $st['commission'] + ($exp[$x['id']]['total'] ?? 0)];
    }
    return $rows;
}

// ---------------- evening summary
function daily_summary($date)
{
    $from = $date . ' 00:00:00';
    $to = $date . ' 23:59:59';
    $execs = execs_list();
    $ids = array_column($execs, 'id');
    $stats = $ids ? exec_stats($ids, $from, $to) : [];
    $store = q1("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS t FROM sales WHERE status = 'paid' AND created_at BETWEEN ? AND ?", [$from, $to]);
    $rows = [];
    foreach ($execs as $x) {
        $id = $x['id'];
        $st = $stats[$id];
        $rows[] = ['user_id' => $id, 'name' => $x['name'], 'sales' => $st['sales'], 'total' => $st['total'], 'commission' => $st['commission'],
            'calls_done' => $st['calls_done'], 'calls_open' => $st['calls_open'], 'calls_overdue' => $st['calls_overdue'],
            'visits' => (int) q1('SELECT COUNT(*) AS n FROM visits WHERE user_id = ? AND created_at BETWEEN ? AND ?', [$id, $from, $to])['n'],
            'leads_new' => (int) q1('SELECT COUNT(*) AS n FROM leads WHERE exec_id = ? AND created_at BETWEEN ? AND ?', [$id, $from, $to])['n'],
            'leads_won' => (int) q1("SELECT COUNT(*) AS n FROM leads WHERE exec_id = ? AND status = 'won' AND updated_at BETWEEN ? AND ?", [$id, $from, $to])['n'],
            'quotes' => (int) q1('SELECT COUNT(*) AS n FROM quotes WHERE exec_id = ? AND created_at BETWEEN ? AND ?', [$id, $from, $to])['n'],
            'collected' => (int) q1('SELECT COALESCE(SUM(p.amount), 0) AS t FROM due_payments p JOIN dues d ON d.id = p.due_id WHERE d.exec_id = ? AND p.created_at BETWEEN ? AND ?', [$id, $from, $to])['t'],
        ];
    }
    $owed = (int) q1("SELECT COALESCE(SUM(amount - paid), 0) AS t FROM dues WHERE status = 'open'")['t'];
    $lines = ['*FOMAXO daily summary* · ' . date('D j M', strtotime($date)), 'Store sales: ' . inr((int) $store['t']) . ' (' . (int) $store['n'] . ' sale' . ((int) $store['n'] === 1 ? '' : 's') . ')', ''];
    foreach ($rows as $r) {
        $bits = [$r['sales'] ? inr($r['total']) . ' (' . $r['sales'] . ' sale' . ($r['sales'] === 1 ? '' : 's') . ')' : 'no sales'];
        $bits[] = $r['visits'] . ' visit' . ($r['visits'] === 1 ? '' : 's');
        $bits[] = $r['calls_done'] . ' call' . ($r['calls_done'] === 1 ? '' : 's') . ' done' . ($r['calls_overdue'] ? ', ' . $r['calls_overdue'] . ' late' : '');
        if ($r['leads_new'] || $r['leads_won']) {
            $bits[] = $r['leads_new'] . ' new lead' . ($r['leads_new'] === 1 ? '' : 's') . ($r['leads_won'] ? ', ' . $r['leads_won'] . ' won' : '');
        }
        if ($r['quotes']) {
            $bits[] = $r['quotes'] . ' quote' . ($r['quotes'] === 1 ? '' : 's');
        }
        if ($r['collected']) {
            $bits[] = inr($r['collected']) . ' collected';
        }
        $lines[] = '• *' . $r['name'] . '*: ' . implode(' · ', $bits);
    }
    if ($owed) {
        $lines[] = '';
        $lines[] = 'Clients still owe: ' . inr($owed);
    }
    return ['date' => $date, 'store' => ['sales' => (int) $store['n'], 'total' => (int) $store['t']], 'rows' => $rows, 'owed' => $owed,
        'text' => implode("\n", $lines), 'send_to' => (string) meta_get('set_summary_wa', '')];
}

/** Motivation for the executive: rank this month, on-time streak, km and visits today. Only their own data. */
function field_boost($uid)
{
    require_once __DIR__ . '/attend.php';
    $execs = execs_list();
    $ids = array_column($execs, 'id');
    $st = $ids ? exec_stats($ids, date('Y-m-01') . ' 00:00:00', day_end()) : [];
    $order = $ids;
    usort($order, function ($a, $b) use ($st) { return $st[$b]['total'] <=> $st[$a]['total']; });
    $pos = array_search($uid, $order, true);
    $rank = $pos === false ? null : $pos + 1;
    $gap = $rank && $rank > 1 ? $st[$order[$rank - 2]]['total'] - $st[$uid]['total'] + 100 : 0;
    $u = att_user($uid);
    $streak = 0;
    if ($u['work_start'] !== '') {
        $days = att_summary($u, date('Y-m-d', time() - 40 * 86400), date('Y-m-d'))['list'];
        foreach ($days as $d) {
            if ($d['late']) {
                break;
            }
            $streak++;
        }
    }
    $km = 0.0;
    $prev = null;
    foreach (route_points($uid, date('Y-m-d')) as $p) {
        if ($prev) {
            $dy = ($p[0] - $prev[0]) * 111.32;
            $dx = ($p[1] - $prev[1]) * 111.32 * cos(deg2rad($p[0]));
            $km += sqrt($dx * $dx + $dy * $dy);
        }
        $prev = $p;
    }
    $me = $st[$uid] ?? ['total' => 0, 'rating' => null, 'sales' => 0];
    return ['rank' => $rank, 'of' => count($ids), 'gap' => $gap, 'streak' => $streak, 'km' => round($km, 1), 'rating' => $me['rating'], 'month_total' => $me['total'],
        'visits_today' => (int) q1('SELECT COUNT(*) AS n FROM visits WHERE user_id = ? AND created_at >= ?', [$uid, day_start()])['n']];
}

function field_api($a, $b)
{
    switch ($a) {
        // ---------- visit check-in
        case 'checkin':
            need_post();
            $u = field_user();
            $cid = (int) ($b['customer_id'] ?? 0) ?: null;
            $lid = (int) ($b['lead_id'] ?? 0) ?: null;
            $name = trim(mb_substr((string) ($b['name'] ?? ''), 0, 100));
            if ($cid) {
                $c = q1('SELECT id, name, exec_id FROM customers WHERE id = ?', [$cid]);
                if (!$c || !client_visible($u, ['exec_id' => $c['exec_id'] === null ? null : (int) $c['exec_id']])) {
                    fail('Client not found.');
                }
                $name = $c['name'];
            } elseif ($lid) {
                $name = lead_get($u, $lid)['name'];
            }
            if ($name === '') {
                fail('Type who you are visiting.');
            }
            $lat = isset($b['lat']) && is_numeric($b['lat']) ? (float) $b['lat'] : null;
            $lng = isset($b['lng']) && is_numeric($b['lng']) ? (float) $b['lng'] : null;
            $id = insert('visits', ['user_id' => $u['id'], 'customer_id' => $cid, 'lead_id' => $lid, 'name' => $name, 'lat' => $lat, 'lng' => $lng,
                'acc' => isset($b['acc']) && is_numeric($b['acc']) ? (int) $b['acc'] : null, 'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 300)), 'created_at' => now()]);
            log_activity($u, 'visit', 'Checked in at ' . $name . ($lat === null ? ' (no location)' : ''));
            json_out(['ok' => true, 'id' => $id]);

        case 'visits':
            $u = field_user();
            $from = field_ymd($_GET['from'] ?? '', date('Y-m-d', time() - 6 * 86400));
            $to = field_ymd($_GET['to'] ?? '', date('Y-m-d'));
            json_out(['visits' => visits_list($u, $from . ' 00:00:00', $to . ' 23:59:59')]);

        // ---------- leads
        case 'leads':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . field_scope($u, 'l.exec_id', $p);
            $counts = ['new' => 0, 'talking' => 0, 'won' => 0, 'lost' => 0];
            foreach (q("SELECT l.status, COUNT(*) AS n FROM leads l WHERE $w GROUP BY l.status", $p)->fetchAll() as $r) {
                $counts[$r['status']] = (int) $r['n'];
            }
            $st = (string) ($_GET['status'] ?? 'new');
            if (isset($counts[$st])) {
                $w .= ' AND l.status = ?';
                $p[] = $st;
            }
            $qq = trim((string) ($_GET['q'] ?? ''));
            if ($qq !== '') {
                $w .= ' AND (l.name LIKE ? OR l.phone LIKE ? OR l.area LIKE ?)';
                array_push($p, "%$qq%", "%$qq%", "%$qq%");
            }
            $rows = q("SELECT l.*, u.name AS exec_name FROM leads l LEFT JOIN users u ON u.id = l.exec_id WHERE $w ORDER BY l.updated_at DESC, l.id DESC LIMIT 300", $p)->fetchAll();
            json_out(['leads' => array_map('lead_out', $rows), 'counts' => $counts]);

        case 'lead_save':
            need_post();
            $u = field_user();
            $id = (int) ($b['id'] ?? 0);
            $data = ['name' => trim(mb_substr((string) ($b['name'] ?? ''), 0, 100)), 'phone' => normalize_phone($b['phone'] ?? ''),
                'area' => trim(mb_substr((string) ($b['area'] ?? ''), 0, 80)), 'source' => trim(mb_substr((string) ($b['source'] ?? ''), 0, 40)),
                'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 500)), 'updated_at' => now()];
            if ($data['name'] === '' && $data['phone'] === '') {
                fail('Type a name or mobile number.');
            }
            if ($id) {
                $old = lead_get($u, $id);
                if ($u['role'] === 'manager' && array_key_exists('exec_id', $b)) {
                    $data['exec_id'] = field_exec_for($u, $b);
                }
                $sets = implode(', ', array_map(function ($k) { return "$k = ?"; }, array_keys($data)));
                q("UPDATE leads SET $sets WHERE id = ?", array_merge(array_values($data), [$id]));
            } else {
                $data += ['status' => 'new', 'exec_id' => field_exec_for($u, $b), 'created_by' => $u['id'], 'created_at' => now()];
                $id = insert('leads', $data);
                log_activity($u, 'lead', 'New lead ' . ($data['name'] ?: $data['phone']));
            }
            json_out(['ok' => true, 'id' => $id]);

        case 'lead_status':
            need_post();
            $u = field_user();
            $l = lead_get($u, (int) ($b['id'] ?? 0));
            $st = (string) ($b['status'] ?? '');
            if (!in_array($st, ['new', 'talking', 'won', 'lost'], true)) {
                fail('Wrong status.');
            }
            $cid = $l['customer_id'] === null ? null : (int) $l['customer_id'];
            if ($st === 'won' && !$cid) {
                if (strlen(preg_replace('/\D/', '', $l['phone'])) < 7) {
                    fail('Add the mobile number first, so they become a client.');
                }
                $cid = find_or_create_customer($l['phone'], $l['name']);
                if ($cid) {
                    q('UPDATE customers SET exec_id = COALESCE(exec_id, ?), area = CASE WHEN area = \'\' THEN ? ELSE area END WHERE id = ?', [$l['exec_id'], $l['area'], $cid]);
                }
            }
            q('UPDATE leads SET status = ?, customer_id = ?, updated_at = ? WHERE id = ?', [$st, $cid, now(), $l['id']]);
            log_activity($u, 'lead', 'Lead ' . ($l['name'] ?: $l['phone']) . ': ' . $st);
            json_out(['ok' => true, 'customer_id' => $cid]);

        // ---------- quotations
        case 'quote_save':
            need_post();
            $u = field_user();
            $items = [];
            foreach ((array) ($b['items'] ?? []) as $it) {
                $qty = max(1, (int) ($it['qty'] ?? 1));
                $pid = (int) ($it['product_id'] ?? 0);
                $price = max(0, (int) ($it['price'] ?? 0));
                if ($pid > 0) {
                    $p = q1('SELECT id, name, variant, price FROM products WHERE id = ?', [$pid]);
                    if (!$p) {
                        continue;
                    }
                    $items[] = ['product_id' => $pid, 'name' => $p['name'], 'variant' => $p['variant'], 'qty' => $qty, 'price' => $price,
                        'list' => $price !== (int) $p['price'] ? (int) $p['price'] : null];
                } else {
                    $items[] = ['product_id' => 0, 'name' => mb_substr((string) ($it['name'] ?? 'Item'), 0, 100), 'variant' => '', 'qty' => $qty, 'price' => $price, 'list' => null];
                }
            }
            if (!$items) {
                fail('Add products to the bag first.');
            }
            $c = (array) ($b['customer'] ?? []);
            $phone = normalize_phone($c['phone'] ?? '');
            $name = trim(mb_substr((string) ($c['name'] ?? ''), 0, 100));
            $cid = strlen(preg_replace('/\D/', '', $phone)) >= 7 ? find_or_create_customer($phone, $name) : null;
            if ($cid && $name === '') {
                $name = (string) q1('SELECT name FROM customers WHERE id = ?', [$cid])['name'];
            }
            if ($name === '' && !$cid) {
                fail('Add the customer first (name and mobile), so you can send them the quotation.');
            }
            $days = max(1, min(90, (int) ($b['valid_days'] ?? 7)));
            $execId = is_exec($u) ? (int) $u['id'] : (((int) ($b['exec_id'] ?? 0)) ?: null);
            $id = insert('quotes', ['quote_no' => '', 'user_id' => $u['id'], 'exec_id' => $execId, 'customer_id' => $cid, 'name' => $name, 'phone' => $phone,
                'items' => json_encode($items, JSON_UNESCAPED_UNICODE), 'subtotal' => (int) ($b['subtotal'] ?? 0), 'discount' => (int) ($b['discount'] ?? 0),
                'vat' => (int) ($b['vat'] ?? 0), 'total' => (int) ($b['total'] ?? 0), 'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 300)),
                'valid_until' => date('Y-m-d', time() + $days * 86400), 'status' => 'open', 'created_at' => now(),
                'store_id' => ((int) ($b['store_id'] ?? 0)) ?: $u['store_id'], 'token' => bin2hex(random_bytes(16))]);
            q('UPDATE quotes SET quote_no = ? WHERE id = ?', ['Q-' . (1000 + $id), $id]);
            log_activity($u, 'quote', 'Quotation Q-' . (1000 + $id) . ' for ' . ($name ?: $phone) . ': ' . inr((int) ($b['total'] ?? 0)));
            json_out(['quote' => quote_out(quote_get($u, $id))]);

        case 'quotes':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . ($u['role'] === 'manager' ? field_scope($u, 'qt.exec_id', $p) : ' AND (qt.exec_id = ? OR qt.user_id = ?)');
            if ($u['role'] !== 'manager') {
                array_push($p, (int) $u['id'], (int) $u['id']);
            }
            $st = (string) ($_GET['status'] ?? 'open');
            if ($st === 'open') {
                $w .= " AND qt.status = 'open'";
            } elseif (in_array($st, ['sold', 'lost'], true)) {
                $w .= ' AND qt.status = ?';
                $p[] = $st;
            }
            $rows = q("SELECT qt.*, u.name AS exec_name, s.receipt_no FROM quotes qt LEFT JOIN users u ON u.id = qt.exec_id LEFT JOIN sales s ON s.id = qt.sale_id
                WHERE $w ORDER BY qt.id DESC LIMIT 200", $p)->fetchAll();
            json_out(['quotes' => array_map('quote_out', $rows)]);

        case 'quote_get':
            $u = field_user();
            json_out(['quote' => quote_out(quote_get($u, (int) ($_GET['id'] ?? 0)))]);

        case 'quote_status':
            need_post();
            $u = field_user();
            $qr = quote_get($u, (int) ($b['id'] ?? 0));
            $st = (string) ($b['status'] ?? '');
            if (!in_array($st, ['open', 'lost'], true) || $qr['status'] === 'sold') {
                fail('This quotation is already sold.');
            }
            q('UPDATE quotes SET status = ?, valid_until = CASE WHEN ? = \'open\' AND valid_until < ? THEN ? ELSE valid_until END WHERE id = ?',
                [$st, $st, date('Y-m-d'), date('Y-m-d', time() + 7 * 86400), $qr['id']]);
            json_out(['ok' => true]);

        // ---------- money owed by clients
        case 'dues':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . field_scope($u, 'd.exec_id', $p);
            if (!empty($_GET['customer'])) {
                $w .= ' AND d.customer_id = ?';
                $p[] = (int) $_GET['customer'];
            }
            $tab = (string) ($_GET['tab'] ?? 'open');
            $totP = $p;
            $tot = q1("SELECT COALESCE(SUM(d.amount - d.paid), 0) AS t, COUNT(*) AS n, COALESCE(SUM(CASE WHEN d.due_date <= ? THEN d.amount - d.paid ELSE 0 END), 0) AS late
                FROM dues d WHERE $w AND d.status = 'open'", array_merge([date('Y-m-d')], $totP));
            if ($tab === 'paid') {
                $list = dues_query("$w AND d.status = 'paid'", $p, 'd.closed_at DESC', 100);
            } else {
                $list = dues_query("$w AND d.status = 'open'", $p);
            }
            json_out(['dues' => $list, 'owed' => (int) $tot['t'], 'count' => (int) $tot['n'], 'due_now' => (int) $tot['late']]);

        case 'due_save':
            need_post();
            $u = field_user();
            $amount = (int) ($b['amount'] ?? 0);
            if ($amount <= 0) {
                fail('Type the amount the client owes.');
            }
            $cid = (int) ($b['customer_id'] ?? 0);
            $c = q1('SELECT id, name, exec_id FROM customers WHERE id = ?', [$cid]);
            if (!$c || !client_visible($u, ['exec_id' => $c['exec_id'] === null ? null : (int) $c['exec_id']])) {
                fail('Pick the client.');
            }
            $execId = is_exec($u) ? (int) $u['id'] : ($c['exec_id'] === null ? null : (int) $c['exec_id']);
            $due = field_ymd($b['due_date'] ?? '', date('Y-m-d', time() + 7 * 86400));
            $sid = (int) ($b['sale_id'] ?? 0) ?: null;
            $id = insert('dues', ['customer_id' => $cid, 'exec_id' => $execId, 'created_by' => $u['id'], 'sale_id' => $sid, 'amount' => $amount, 'paid' => 0,
                'due_date' => $due, 'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 200)), 'status' => 'open', 'reminded' => 0, 'created_at' => now()]);
            log_activity($u, 'due', $c['name'] . ' owes ' . inr($amount) . ' (by ' . $due . ')');
            json_out(['ok' => true, 'id' => $id]);

        case 'due_pay':
            need_post();
            $u = field_user();
            $d = due_get($u, (int) ($b['id'] ?? 0));
            $left = (int) $d['amount'] - (int) $d['paid'];
            $amt = min($left, (int) ($b['amount'] ?? 0));
            if ($amt <= 0) {
                fail('Type the amount received.');
            }
            $m = in_array($b['method'] ?? '', ['cash', 'upi', 'card', 'bank'], true) ? $b['method'] : 'cash';
            insert('due_payments', ['due_id' => $d['id'], 'amount' => $amt, 'method' => $m, 'user_id' => $u['id'], 'created_at' => now()]);
            $done = $amt >= $left;
            q('UPDATE dues SET paid = paid + ?, status = ?, closed_at = ? WHERE id = ?', [$amt, $done ? 'paid' : 'open', $done ? now() : null, $d['id']]);
            if (!$done && !empty($b['next_date'])) {
                q('UPDATE dues SET due_date = ? WHERE id = ?', [field_ymd($b['next_date'], $d['due_date']), $d['id']]);
            }
            log_activity($u, 'due', 'Received ' . inr($amt) . ' (' . $m . ')' . ($done ? ', fully paid' : ''));
            json_out(['ok' => true, 'paid_off' => $done, 'left' => $left - $amt]);

        case 'due_later':
            need_post();
            $u = field_user();
            $d = due_get($u, (int) ($b['id'] ?? 0));
            q('UPDATE dues SET due_date = ? WHERE id = ?', [field_ymd($b['due_date'] ?? '', date('Y-m-d', time() + 86400)), $d['id']]);
            json_out(['ok' => true]);

        case 'due_reminded':
            need_post();
            $u = field_user();
            $d = due_get($u, (int) ($b['id'] ?? 0));
            q('UPDATE dues SET reminded = reminded + 1, reminded_at = ? WHERE id = ?', [now(), $d['id']]);
            json_out(['ok' => true]);

        // ---------- commission payout sheet
        case 'payouts':
            $u = field_user();
            $month = preg_match('/^\d{4}-\d{2}$/', (string) ($_GET['month'] ?? '')) ? $_GET['month'] : date('Y-m');
            json_out(['month' => $month, 'rows' => payout_rows($month, $u['role'] === 'manager' ? 0 : (int) $u['id'])]);

        case 'payout_mark':
            need_post();
            $me = require_manager();
            $month = preg_match('/^\d{4}-\d{2}$/', (string) ($b['month'] ?? '')) ? $b['month'] : '';
            $uid = (int) ($b['user_id'] ?? 0);
            if (!$month || !q1("SELECT id FROM users WHERE id = ? AND role = 'sales'", [$uid])) {
                fail('Pick the month and executive.');
            }
            q('DELETE FROM commission_payouts WHERE user_id = ? AND month = ?', [$uid, $month]);
            if (empty($b['undo'])) {
                $amt = max(0, (int) ($b['amount'] ?? 0));
                insert('commission_payouts', ['user_id' => $uid, 'month' => $month, 'amount' => $amt, 'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 100)),
                    'paid_by' => $me['id'], 'paid_at' => now()]);
                log_activity($me, 'payout', 'Commission ' . $month . ' paid: ' . inr($amt));
            }
            json_out(['ok' => true]);

        // ---------- evening summary
        case 'summary':
            require_manager();
            json_out(daily_summary(field_ymd($_GET['date'] ?? '', date('Y-m-d'))));

        case 'summary_to':
            need_post();
            require_manager();
            $ph = preg_replace('/\D/', '', (string) ($b['phone'] ?? ''));
            meta_set('set_summary_wa', $ph);
            json_out(['ok' => true, 'send_to' => $ph]);

        // ---------- the executive's field numbers for My day
        case 'myfield':
            $u = field_user();
            $uid = $u['role'] === 'manager' && !empty($_GET['user']) ? (int) $_GET['user'] : (int) $u['id'];
            $last = date('Y-m', strtotime(date('Y-m-01') . ' -1 month'));
            $pr = payout_rows($last, $uid);
            json_out([
                'visits' => visits_list(['role' => 'sales', 'id' => $uid], date('Y-m-d') . ' 00:00:00', date('Y-m-d') . ' 23:59:59', 20),
                'dues' => dues_query("d.exec_id = ? AND d.status = 'open' AND d.due_date <= ?", [$uid, date('Y-m-d')], 'd.due_date, d.id', 10),
                'owed' => (int) q1("SELECT COALESCE(SUM(amount - paid), 0) AS t FROM dues WHERE exec_id = ? AND status = 'open'", [$uid])['t'],
                'leads' => (int) q1("SELECT COUNT(*) AS n FROM leads WHERE exec_id = ? AND status IN ('new', 'talking')", [$uid])['n'],
                'quotes' => (int) q1("SELECT COUNT(*) AS n FROM quotes WHERE exec_id = ? AND status = 'open' AND valid_until >= ?", [$uid, date('Y-m-d')])['n'],
                'payout' => $pr ? $pr[0] + ['month' => $last] : null,
                'boost' => field_boost($uid),
            ]);
    }
    fail('Unknown action.', 404);
}
