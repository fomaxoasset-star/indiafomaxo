<?php
// Sales executives, part 3: leave requests, expense claims (with a bill photo; approved ones are added to the
// monthly payout sheet) and product catalogues an executive shares with a client (catalog.php, link + PDF).

function leave_out($r)
{
    return ['id' => (int) $r['id'], 'user_id' => (int) $r['user_id'], 'name' => (string) ($r['u_name'] ?? ''), 'from' => $r['from_day'], 'to' => $r['to_day'],
        'days' => leave_days($r['from_day'], $r['to_day'], $r['kind']), 'kind' => $r['kind'], 'reason' => $r['reason'], 'status' => $r['status'],
        'reply' => $r['reply'], 'decided_by' => (string) ($r['d_name'] ?? ''), 'decided_at' => $r['decided_at'], 'created_at' => $r['created_at']];
}

function leave_days($from, $to, $kind)
{
    if ($kind === 'half') {
        return 0.5;
    }
    return (int) round((strtotime($to) - strtotime($from)) / 86400) + 1;
}

function expense_out($r, $withPhoto = false)
{
    $o = ['id' => (int) $r['id'], 'user_id' => (int) $r['user_id'], 'name' => (string) ($r['u_name'] ?? ''), 'day' => $r['day'], 'kind' => $r['kind'],
        'amount' => (int) $r['amount'], 'km' => $r['km'] === null ? null : (int) $r['km'], 'note' => $r['note'], 'has_photo' => (bool) $r['has_photo'],
        'status' => $r['status'], 'reply' => $r['reply'], 'decided_by' => (string) ($r['d_name'] ?? ''), 'decided_at' => $r['decided_at'], 'created_at' => $r['created_at']];
    if ($withPhoto) {
        $o['photo'] = $r['photo'];
    }
    return $o;
}

/** Approved expenses for each executive in a month ('YYYY-MM'), keyed by user id. */
function expenses_for_month($month)
{
    $out = [];
    foreach (q("SELECT user_id, COALESCE(SUM(amount), 0) AS t, COUNT(*) AS n FROM expenses WHERE status = 'approved' AND day BETWEEN ? AND ? GROUP BY user_id",
        [$month . '-01', $month . '-31'])->fetchAll() as $r) {
        $out[(int) $r['user_id']] = ['total' => (int) $r['t'], 'count' => (int) $r['n']];
    }
    return $out;
}

/** Approved leave of one executive between two days: list of days (Y-m-d) and the count (half days count 0.5). */
function leave_on($uid, $fromDay, $toDay)
{
    $days = [];
    $count = 0;
    foreach (q("SELECT from_day, to_day, kind FROM leaves WHERE user_id = ? AND status = 'approved' AND to_day >= ? AND from_day <= ?", [$uid, $fromDay, $toDay])->fetchAll() as $r) {
        for ($t = strtotime(max($r['from_day'], $fromDay)); $t <= strtotime(min($r['to_day'], $toDay)); $t += 86400) {
            $d = date('Y-m-d', $t);
            if (!isset($days[$d])) {
                $days[$d] = $r['kind'];
                $count += $r['kind'] === 'half' ? 0.5 : 1;
            }
        }
    }
    return ['days' => $days, 'count' => $count];
}

function catalog_items($u, $productIds, $customerId)
{
    $prices = [];
    if ($customerId) {
        foreach (q('SELECT product_id, price FROM client_prices WHERE customer_id = ?', [$customerId])->fetchAll() as $r) {
            $prices[(int) $r['product_id']] = (int) $r['price'];
        }
    }
    $items = [];
    foreach (array_slice(array_unique(array_map('intval', $productIds)), 0, 60) as $pid) {
        $p = q1('SELECT id, name, variant, price, image, family, compare_at FROM products WHERE id = ? AND active = 1', [$pid]);
        if (!$p) {
            continue;
        }
        $deal = $prices[$pid] ?? null;
        $items[] = ['product_id' => (int) $p['id'], 'name' => $p['name'], 'variant' => $p['variant'], 'family' => (string) $p['family'], 'image' => (string) $p['image'],
            'price' => $deal !== null ? $deal : (int) $p['price'], 'was' => $deal !== null && $deal < (int) $p['price'] ? (int) $p['price'] : ((int) $p['compare_at'] > (int) $p['price'] ? (int) $p['compare_at'] : null),
            'client_price' => $deal !== null];
    }
    return $items;
}

function catalog_out($r)
{
    return ['id' => (int) $r['id'], 'token' => $r['token'], 'url' => cfg('base_url') . '/catalog.php?t=' . $r['token'], 'name' => $r['name'], 'phone' => $r['phone'],
        'customer_id' => $r['customer_id'] === null ? null : (int) $r['customer_id'], 'exec_id' => $r['exec_id'] === null ? null : (int) $r['exec_id'],
        'exec_name' => (string) ($r['exec_name'] ?? ''), 'items' => json_decode($r['items'], true) ?: [], 'note' => $r['note'], 'created_at' => $r['created_at']];
}

function extras_api($a, $b)
{
    switch ($a) {
        // ---------- leave
        case 'leaves':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . field_scope($u, 'l.user_id', $p);
            $st = (string) ($_GET['status'] ?? '');
            if (in_array($st, ['pending', 'approved', 'rejected'], true)) {
                $w .= ' AND l.status = ?';
                $p[] = $st;
            } else {
                $w .= ' AND (l.status = \'pending\' OR l.to_day >= ?)';
                $p[] = date('Y-m-d', strtotime('-60 days'));
            }
            $rows = q("SELECT l.*, u.name AS u_name, d.name AS d_name FROM leaves l JOIN users u ON u.id = l.user_id LEFT JOIN users d ON d.id = l.decided_by
                       WHERE $w ORDER BY l.status = 'pending' DESC, l.from_day DESC LIMIT 100", $p)->fetchAll();
            json_out(['leaves' => array_map('leave_out', $rows)]);

        case 'leave_save':
            need_post();
            $u = require_user();
            if (!is_exec($u)) {
                fail('Leave requests are for sales executives.');
            }
            $from = (string) ($b['from'] ?? '');
            $to = (string) ($b['to'] ?? $from);
            $kind = in_array($b['kind'] ?? '', ['leave', 'sick', 'half'], true) ? $b['kind'] : 'leave';
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) || $to < $from) {
                fail('Pick the days.');
            }
            if ($kind === 'half') {
                $to = $from;
            }
            if ((strtotime($to) - strtotime($from)) / 86400 > 60) {
                fail('At most 60 days in one request.');
            }
            if (q1("SELECT id FROM leaves WHERE user_id = ? AND status <> 'rejected' AND to_day >= ? AND from_day <= ?", [$u['id'], $from, $to])) {
                fail('You already asked for leave on these days.');
            }
            $id = insert('leaves', ['user_id' => $u['id'], 'from_day' => $from, 'to_day' => $to, 'kind' => $kind,
                'reason' => trim(mb_substr((string) ($b['reason'] ?? ''), 0, 300)), 'status' => 'pending', 'created_at' => now()]);
            log_activity($u, 'leave', 'Asked for leave ' . $from . ($to !== $from ? ' to ' . $to : ''));
            json_out(['ok' => true, 'id' => $id]);

        case 'leave_decide':
            need_post();
            $me = require_manager();
            $l = q1('SELECT l.*, u.name AS u_name FROM leaves l JOIN users u ON u.id = l.user_id WHERE l.id = ?', [(int) ($b['id'] ?? 0)]);
            if (!$l) {
                fail('Leave request not found.', 404);
            }
            $st = in_array($b['status'] ?? '', ['approved', 'rejected', 'pending'], true) ? $b['status'] : 'approved';
            q('UPDATE leaves SET status = ?, decided_by = ?, decided_at = ?, reply = ? WHERE id = ?',
                [$st, $st === 'pending' ? null : $me['id'], $st === 'pending' ? null : now(), trim(mb_substr((string) ($b['reply'] ?? ''), 0, 300)), $l['id']]);
            log_activity($me, 'leave', ucfirst($st) . ' leave of ' . $l['u_name'] . ' ' . $l['from_day'] . ($l['to_day'] !== $l['from_day'] ? ' to ' . $l['to_day'] : ''));
            json_out(['ok' => true]);

        case 'leave_cancel':
            need_post();
            $u = require_user();
            q("DELETE FROM leaves WHERE id = ? AND user_id = ? AND status = 'pending'", [(int) ($b['id'] ?? 0), $u['id']]);
            json_out(['ok' => true]);

        // ---------- expenses
        case 'expenses':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . field_scope($u, 'e.user_id', $p);
            $month = preg_match('/^\d{4}-\d{2}$/', (string) ($_GET['month'] ?? '')) ? $_GET['month'] : '';
            if ($month) {
                $w .= ' AND e.day BETWEEN ? AND ?';
                array_push($p, $month . '-01', $month . '-31');
            } else {
                $w .= " AND (e.status = 'pending' OR e.day >= ?)";
                $p[] = date('Y-m-d', strtotime('-45 days'));
            }
            $rows = q("SELECT e.id, e.user_id, e.day, e.kind, e.amount, e.km, e.note, e.status, e.reply, e.decided_at, e.created_at, CASE WHEN e.photo IS NULL OR e.photo = '' THEN 0 ELSE 1 END AS has_photo,
                       u.name AS u_name, d.name AS d_name FROM expenses e JOIN users u ON u.id = e.user_id LEFT JOIN users d ON d.id = e.decided_by
                       WHERE $w ORDER BY e.status = 'pending' DESC, e.day DESC, e.id DESC LIMIT 200", $p)->fetchAll();
            $list = array_map('expense_out', $rows);
            $sum = ['pending' => 0, 'approved' => 0];
            foreach ($list as $x) {
                if (isset($sum[$x['status']])) {
                    $sum[$x['status']] += $x['amount'];
                }
            }
            json_out(['expenses' => $list, 'sum' => $sum]);

        case 'expense_photo':
            $u = field_user();
            $e = q1('SELECT user_id, photo FROM expenses WHERE id = ?', [(int) ($_GET['id'] ?? 0)]);
            if (!$e || ($u['role'] !== 'manager' && (int) $e['user_id'] !== (int) $u['id'])) {
                fail('Not found.', 404);
            }
            json_out(['photo' => $e['photo']]);

        case 'expense_save':
            need_post();
            $u = require_user();
            if (!is_exec($u)) {
                fail('Expense claims are for sales executives.');
            }
            $day = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($b['day'] ?? '')) ? $b['day'] : date('Y-m-d');
            if ($day > date('Y-m-d')) {
                fail('The bill date cannot be in the future.');
            }
            $amount = (int) ($b['amount'] ?? 0);
            if ($amount <= 0 || $amount > 10000000) {
                fail('Type the amount on the bill.');
            }
            $kind = in_array($b['kind'] ?? '', ['fuel', 'travel', 'food', 'other'], true) ? $b['kind'] : 'other';
            $photo = (string) ($b['photo'] ?? '');
            if ($photo !== '' && (strpos($photo, 'data:image/jpeg;base64,') !== 0 || strlen($photo) > 700000)) {
                fail('The bill photo could not be read. Take it again.');
            }
            $id = insert('expenses', ['user_id' => $u['id'], 'day' => $day, 'kind' => $kind, 'amount' => $amount, 'km' => ((int) ($b['km'] ?? 0)) ?: null,
                'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 300)), 'photo' => $photo !== '' ? $photo : null, 'status' => 'pending', 'created_at' => now()]);
            log_activity($u, 'expense', 'Expense claim ' . inr($amount) . ' (' . $kind . ')');
            json_out(['ok' => true, 'id' => $id]);

        case 'expense_decide':
            need_post();
            $me = require_manager();
            $e = q1('SELECT e.id, e.amount, e.status, u.name AS u_name FROM expenses e JOIN users u ON u.id = e.user_id WHERE e.id = ?', [(int) ($b['id'] ?? 0)]);
            if (!$e) {
                fail('Expense not found.', 404);
            }
            $st = in_array($b['status'] ?? '', ['approved', 'rejected', 'pending'], true) ? $b['status'] : 'approved';
            q('UPDATE expenses SET status = ?, decided_by = ?, decided_at = ?, reply = ? WHERE id = ?',
                [$st, $st === 'pending' ? null : $me['id'], $st === 'pending' ? null : now(), trim(mb_substr((string) ($b['reply'] ?? ''), 0, 300)), $e['id']]);
            log_activity($me, 'expense', ucfirst($st) . ' expense ' . inr((int) $e['amount']) . ' of ' . $e['u_name']);
            json_out(['ok' => true]);

        case 'expense_cancel':
            need_post();
            $u = require_user();
            q("DELETE FROM expenses WHERE id = ? AND user_id = ? AND status = 'pending'", [(int) ($b['id'] ?? 0), $u['id']]);
            json_out(['ok' => true]);

        // ---------- what the manager has to decide (badge + bar)
        case 'pending':
            require_manager();
            json_out(['leaves' => (int) q1("SELECT COUNT(*) AS n FROM leaves WHERE status = 'pending'")['n'],
                'expenses' => (int) q1("SELECT COUNT(*) AS n FROM expenses WHERE status = 'pending'")['n']]);

        // ---------- catalogues
        case 'catalog_save':
            need_post();
            $u = field_user();
            $cid = (int) ($b['customer_id'] ?? 0) ?: null;
            $name = trim(mb_substr((string) ($b['name'] ?? ''), 0, 100));
            $phone = normalize_phone((string) ($b['phone'] ?? ''));
            if ($cid) {
                $c = q1('SELECT id, name, phone FROM customers WHERE id = ?', [$cid]);
                if (!$c) {
                    fail('Client not found.');
                }
                $name = $name ?: (string) $c['name'];
                $phone = $phone ?: (string) $c['phone'];
            }
            $items = catalog_items($u, (array) ($b['products'] ?? []), $cid);
            if (!$items) {
                fail('Pick at least one product.');
            }
            $execId = is_exec($u) ? (int) $u['id'] : (((int) ($b['exec_id'] ?? 0)) ?: null);
            $tok = bin2hex(random_bytes(16));
            $id = insert('catalogs', ['token' => $tok, 'user_id' => $u['id'], 'exec_id' => $execId, 'customer_id' => $cid, 'store_id' => ((int) ($b['store_id'] ?? 0)) ?: $u['store_id'],
                'name' => $name, 'phone' => strpos($phone, 'e:') === 0 ? '' : $phone, 'items' => json_encode($items, JSON_UNESCAPED_UNICODE),
                'note' => trim(mb_substr((string) ($b['note'] ?? ''), 0, 300)), 'created_at' => now()]);
            log_activity($u, 'catalog', 'Catalogue of ' . count($items) . ' products' . ($name ? ' for ' . $name : ''));
            $r = q1('SELECT c.*, u.name AS exec_name FROM catalogs c LEFT JOIN users u ON u.id = c.exec_id WHERE c.id = ?', [$id]);
            json_out(['catalog' => catalog_out($r)]);

        case 'catalogs':
            $u = field_user();
            $p = [];
            $w = '1 = 1' . ($u['role'] === 'manager' ? field_scope($u, 'c.exec_id', $p) : ' AND (c.exec_id = ? OR c.user_id = ?)');
            if ($u['role'] !== 'manager') {
                array_push($p, (int) $u['id'], (int) $u['id']);
            }
            $rows = q("SELECT c.*, u.name AS exec_name FROM catalogs c LEFT JOIN users u ON u.id = c.exec_id WHERE $w ORDER BY c.id DESC LIMIT 50", $p)->fetchAll();
            json_out(['catalogs' => array_map('catalog_out', $rows)]);
    }
    fail('Unknown action.', 404);
}
