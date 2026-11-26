<?php
// Attendance for sales executives: the owner sets working hours; the executive punches in and out with the
// phone's own fingerprint / face unlock (WebAuthn passkey, free, nothing leaves the phone but a signature) or,
// on phones without it, a selfie. While punched in, and only while the app is open, the location is saved
// every few minutes so the owner sees the day's route. It stops at punch out.

// ---------------- tiny CBOR reader (enough for WebAuthn: ints, bytes, text, arrays, maps, simple values)
function cbor_read($s, &$o)
{
    $b = ord($s[$o++]);
    $mt = $b >> 5;
    $ai = $b & 31;
    if ($ai < 24) {
        $v = $ai;
    } elseif ($ai === 24) {
        $v = ord($s[$o]);
        $o += 1;
    } elseif ($ai === 25) {
        $v = unpack('n', substr($s, $o, 2))[1];
        $o += 2;
    } elseif ($ai === 26) {
        $v = unpack('N', substr($s, $o, 4))[1];
        $o += 4;
    } elseif ($ai === 27) {
        $v = unpack('J', substr($s, $o, 8))[1];
        $o += 8;
    } else {
        throw new RuntimeException('cbor');
    }
    switch ($mt) {
        case 0: return $v;
        case 1: return -1 - $v;
        case 2: case 3: $r = substr($s, $o, $v); $o += $v; return $r;
        case 4: $a = []; for ($i = 0; $i < $v; $i++) { $a[] = cbor_read($s, $o); } return $a;
        case 5: $m = []; for ($i = 0; $i < $v; $i++) { $k = cbor_read($s, $o); $m[$k] = cbor_read($s, $o); } return $m;
        case 7: return $v === 20 ? false : ($v === 21 ? true : null);
    }
    throw new RuntimeException('cbor');
}

function b64u_dec($s)
{
    return base64_decode(strtr((string) $s, '-_', '+/') . str_repeat('=', (4 - strlen((string) $s) % 4) % 4));
}

function b64u_enc($s)
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function der_len($n)
{
    if ($n < 128) {
        return chr($n);
    }
    $b = ltrim(pack('N', $n), "\0");
    return chr(0x80 | strlen($b)) . $b;
}

function der_int($x)
{
    $x = ltrim($x, "\0");
    if ($x === '' || ord($x[0]) & 0x80) {
        $x = "\0" . $x;
    }
    return "\x02" . der_len(strlen($x)) . $x;
}

/** COSE public key (ES256 or RS256) → PEM */
function cose_to_pem($k)
{
    if (($k[1] ?? 0) === 2 && isset($k[-2], $k[-3])) {
        $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . "\x04" . $k[-2] . $k[-3];
    } elseif (($k[1] ?? 0) === 3 && isset($k[-1], $k[-2])) {
        $rsa = der_int($k[-1]) . der_int($k[-2]);
        $rsa = "\x30" . der_len(strlen($rsa)) . $rsa;
        $bits = "\x03" . der_len(strlen($rsa) + 1) . "\0" . $rsa;
        $alg = hex2bin('300d06092a864886f70d0101010500');
        $der = "\x30" . der_len(strlen($alg . $bits)) . $alg . $bits;
    } else {
        fail('This phone’s fingerprint key is not supported. Use a selfie instead.');
    }
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function wa_rp_id()
{
    return preg_replace('/:\d+$/', '', strtolower((string) ($_SERVER['HTTP_HOST'] ?? 'localhost')));
}

function wa_origin_ok($origin)
{
    $host = parse_url((string) $origin, PHP_URL_HOST);
    return $host && strtolower($host) === wa_rp_id();
}

function wa_challenge($uid)
{
    $c = random_bytes(32);
    meta_set('wa_ch_' . $uid, b64u_enc($c) . '|' . time());
    return b64u_enc($c);
}

function wa_check_client($uid, $cdj, $type)
{
    $cd = json_decode($cdj, true);
    $saved = explode('|', (string) meta_get('wa_ch_' . $uid, ''));
    q('DELETE FROM meta WHERE k = ?', ['wa_ch_' . $uid]);
    if (!$cd || ($cd['type'] ?? '') !== $type || count($saved) !== 2 || !hash_equals($saved[0], (string) ($cd['challenge'] ?? '')) || time() - (int) $saved[1] > 300) {
        fail('Fingerprint check expired. Try again.');
    }
    if (!wa_origin_ok($cd['origin'] ?? '')) {
        fail('Fingerprint check came from the wrong website.');
    }
}

function wa_check_auth_data($ad)
{
    if (strlen($ad) < 37 || !hash_equals(hash('sha256', wa_rp_id(), true), substr($ad, 0, 32))) {
        fail('Fingerprint check came from the wrong website.');
    }
    $flags = ord($ad[32]);
    if (!($flags & 0x01) || !($flags & 0x04)) {
        fail('The phone did not confirm your fingerprint or face. Try again.');
    }
    return $flags;
}

/** Verify a passkey signature from navigator.credentials.get(); returns true or fails. */
function wa_verify_punch($u, $b)
{
    $pk = q1('SELECT * FROM passkeys WHERE user_id = ? AND cred_id = ?', [$u['id'], (string) ($b['cred_id'] ?? '')]);
    if (!$pk) {
        fail('This phone’s fingerprint is not set up for you yet. Tap “Set up fingerprint”.');
    }
    $cdj = b64u_dec($b['client_data'] ?? '');
    $ad = b64u_dec($b['auth_data'] ?? '');
    $sig = b64u_dec($b['signature'] ?? '');
    wa_check_client($u['id'], $cdj, 'webauthn.get');
    wa_check_auth_data($ad);
    if (openssl_verify($ad . hash('sha256', $cdj, true), $sig, $pk['pubkey'], OPENSSL_ALGO_SHA256) !== 1) {
        fail('Fingerprint check failed. Try again.');
    }
    $count = unpack('N', substr($ad, 33, 4))[1];
    q('UPDATE passkeys SET sign_count = ? WHERE id = ?', [$count, $pk['id']]);
    return true;
}

// ---------------- hours
function att_user($uid)
{
    $u = q1('SELECT id, name, role, work_start, work_end, work_days, track_every FROM users WHERE id = ?', [(int) $uid]);
    if (!$u) {
        fail('Not found.', 404);
    }
    return $u;
}

function att_secs($r, $now)
{
    $in = strtotime($r['in_at']);
    $out = $r['out_at'] ? strtotime($r['out_at']) : $now;
    return max(0, $out - $in);
}

/** Hours worked, late arrivals and early leaves for one person between two days (Y-m-d). */
function att_summary($u, $fromDay, $toDay)
{
    $now = time();
    $rows = q('SELECT id, day, in_at, out_at, in_how, out_how FROM attendance WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY in_at', [$u['id'], $fromDay, $toDay])->fetchAll();
    $byDay = [];
    foreach ($rows as $r) {
        $byDay[$r['day']][] = $r;
    }
    $secs = 0;
    $late = 0;
    $early = 0;
    $days = [];
    foreach ($byDay as $day => $list) {
        $s = 0;
        foreach ($list as $r) {
            $s += att_secs($r, $now);
        }
        $first = $list[0]['in_at'];
        $last = end($list);
        $isLate = $u['work_start'] !== '' && substr($first, 11, 5) > date('H:i', strtotime($day . ' ' . $u['work_start'] . ' +10 minutes'));
        $isEarly = $u['work_end'] !== '' && $last['out_at'] && substr($last['out_at'], 11, 5) < $u['work_end'];
        $secs += $s;
        $late += $isLate ? 1 : 0;
        $early += $isEarly ? 1 : 0;
        $days[] = ['day' => $day, 'secs' => $s, 'first_in' => $first, 'last_out' => $last['out_at'], 'open' => !$last['out_at'], 'late' => $isLate, 'early' => $isEarly,
            'how' => $list[0]['in_how']];
    }
    return ['secs' => $secs, 'days' => count($byDay), 'late' => $late, 'early' => $early, 'list' => array_reverse($days)];
}

function att_status($u)
{
    $open = q1('SELECT id, in_at, in_how, track FROM attendance WHERE user_id = ? AND out_at IS NULL ORDER BY id DESC LIMIT 1', [$u['id']]);
    $today = date('Y-m-d');
    $weekFrom = date('Y-m-d', strtotime('monday this week'));
    $monthFrom = date('Y-m-01');
    $wd = (int) date('N');
    $workday = in_array((string) $wd, explode(',', $u['work_days']), true);
    $last = q1('SELECT at FROM loc_points WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$u['id']]);
    return [
        'user_id' => (int) $u['id'], 'name' => $u['name'],
        'hours' => ['start' => $u['work_start'], 'end' => $u['work_end'], 'days' => $u['work_days'], 'track_every' => (int) $u['track_every'], 'workday' => $workday],
        'open' => $open ? ['id' => (int) $open['id'], 'in_at' => $open['in_at'], 'secs' => max(0, time() - strtotime($open['in_at'])), 'how' => $open['in_how'], 'track' => (bool) $open['track']] : null,
        'today' => att_summary($u, $today, $today),
        'week' => att_summary($u, $weekFrom, $today),
        'month' => att_summary($u, $monthFrom, $today),
        'passkey' => (bool) q1('SELECT id FROM passkeys WHERE user_id = ? LIMIT 1', [$u['id']]),
        'leave' => att_leave($u['id'], $today, $monthFrom),
        'last_loc_at' => $last['at'] ?? null,
    ];
}

/** Approved leave today and this month, and the next pending or approved leave. */
function att_leave($uid, $today, $monthFrom)
{
    require_once __DIR__ . '/extras.php';
    $m = leave_on($uid, $monthFrom, date('Y-m-t'));
    $next = q1("SELECT from_day, to_day, kind, status FROM leaves WHERE user_id = ? AND status <> 'rejected' AND to_day >= ? ORDER BY from_day LIMIT 1", [$uid, $today]);
    return ['today' => $m['days'][$today] ?? null, 'month' => $m['count'],
        'next' => $next ? ['from' => $next['from_day'], 'to' => $next['to_day'], 'kind' => $next['kind'], 'status' => $next['status']] : null];
}

/** Keep a light route: drop points within 30 m of the last kept one and cap the count. */
function route_points($uid, $day)
{
    $rows = q('SELECT lat, lng, acc, at FROM loc_points WHERE user_id = ? AND at BETWEEN ? AND ? ORDER BY id', [$uid, $day . ' 00:00:00', $day . ' 23:59:59'])->fetchAll();
    $out = [];
    $prev = null;
    foreach ($rows as $r) {
        $p = [(float) $r['lat'], (float) $r['lng'], substr($r['at'], 11, 5)];
        if ($prev) {
            $dy = ($p[0] - $prev[0]) * 111320;
            $dx = ($p[1] - $prev[1]) * 111320 * cos(deg2rad($p[0]));
            if (sqrt($dx * $dx + $dy * $dy) < 30) {
                continue;
            }
        }
        $out[] = $p;
        $prev = $p;
    }
    if (count($out) > 400) {
        $step = count($out) / 400;
        $thin = [];
        for ($i = 0; $i < 400; $i++) {
            $thin[] = $out[(int) floor($i * $step)];
        }
        $thin[] = end($out);
        $out = $thin;
    }
    return $out;
}

function attend_api($a, $b)
{
    switch ($a) {
        case 'status':
            $u = require_user();
            $uid = $u['role'] === 'manager' && !empty($_GET['user']) ? (int) $_GET['user'] : (int) $u['id'];
            json_out(att_status(att_user($uid)));

        case 'team':
            require_manager();
            $out = [];
            foreach (execs_list() as $x) {
                $out[] = att_status(att_user($x['id']));
            }
            json_out(['team' => $out]);

        case 'pk_options':
            $u = require_user();
            $mode = ($_GET['mode'] ?? '') === 'register' ? 'register' : 'auth';
            $ch = wa_challenge($u['id']);
            if ($mode === 'register') {
                json_out(['challenge' => $ch, 'rp' => ['name' => 'FOMAXO POS', 'id' => wa_rp_id()],
                    'user' => ['id' => b64u_enc('u' . $u['id']), 'name' => $u['username'] ?? $u['name'], 'displayName' => $u['name']],
                    'exclude' => array_column(q('SELECT cred_id FROM passkeys WHERE user_id = ?', [$u['id']])->fetchAll(), 'cred_id')]);
            }
            json_out(['challenge' => $ch, 'rp_id' => wa_rp_id(), 'allow' => array_column(q('SELECT cred_id FROM passkeys WHERE user_id = ?', [$u['id']])->fetchAll(), 'cred_id')]);

        case 'pk_register':
            need_post();
            $u = require_user();
            $cdj = b64u_dec($b['client_data'] ?? '');
            wa_check_client($u['id'], $cdj, 'webauthn.create');
            $o = 0;
            $att = cbor_read(b64u_dec($b['attestation'] ?? ''), $o);
            $ad = (string) ($att['authData'] ?? '');
            $flags = wa_check_auth_data($ad);
            if (!($flags & 0x40) || strlen($ad) < 55) {
                fail('The phone did not return a fingerprint key. Try again.');
            }
            $len = unpack('n', substr($ad, 53, 2))[1];
            $credId = substr($ad, 55, $len);
            $o = 55 + $len;
            $pem = cose_to_pem(cbor_read($ad, $o));
            $cid = b64u_enc($credId);
            q('DELETE FROM passkeys WHERE cred_id = ?', [$cid]);
            insert('passkeys', ['user_id' => $u['id'], 'cred_id' => $cid, 'pubkey' => $pem, 'sign_count' => unpack('N', substr($ad, 33, 4))[1], 'created_at' => now()]);
            log_activity($u, 'attendance', 'Set up fingerprint / face unlock for punching in');
            json_out(['ok' => true]);

        case 'punch':
            need_post();
            $u = require_user();
            $au = att_user($u['id']);
            $how = (string) ($b['how'] ?? '');
            $photo = null;
            if ($how === 'finger') {
                wa_verify_punch($u, $b);
            } elseif ($how === 'selfie') {
                $photo = (string) ($b['photo'] ?? '');
                if (strpos($photo, 'data:image/jpeg;base64,') !== 0 || strlen($photo) > 400000 || strlen($photo) < 2000) {
                    fail('Take a selfie to punch in.');
                }
            } else {
                fail('Use your fingerprint, face or a selfie.');
            }
            $lat = isset($b['lat']) && is_numeric($b['lat']) ? (float) $b['lat'] : null;
            $lng = isset($b['lng']) && is_numeric($b['lng']) ? (float) $b['lng'] : null;
            $open = q1('SELECT id FROM attendance WHERE user_id = ? AND out_at IS NULL ORDER BY id DESC LIMIT 1', [$u['id']]);
            if (($b['dir'] ?? '') === 'out') {
                if (!$open) {
                    fail('You are not punched in.');
                }
                q('UPDATE attendance SET out_at = ?, out_how = ?, out_lat = ?, out_lng = ?, out_photo = ? WHERE id = ?', [now(), $how, $lat, $lng, $photo, $open['id']]);
                if ($lat !== null) {
                    insert('loc_points', ['user_id' => $u['id'], 'att_id' => $open['id'], 'lat' => $lat, 'lng' => $lng, 'acc' => null, 'at' => now()]);
                }
                log_activity($u, 'attendance', 'Punched out (' . ($how === 'finger' ? 'fingerprint / face' : 'selfie') . ')');
            } else {
                if ($open) {
                    fail('You are already punched in.');
                }
                $track = !empty($b['track']) && (int) $au['track_every'] > 0 ? 1 : 0;
                $id = insert('attendance', ['user_id' => $u['id'], 'day' => date('Y-m-d'), 'in_at' => now(), 'in_how' => $how, 'in_lat' => $lat, 'in_lng' => $lng,
                    'in_photo' => $photo, 'track' => $track]);
                if ($lat !== null) {
                    insert('loc_points', ['user_id' => $u['id'], 'att_id' => $id, 'lat' => $lat, 'lng' => $lng, 'acc' => null, 'at' => now()]);
                }
                log_activity($u, 'attendance', 'Punched in (' . ($how === 'finger' ? 'fingerprint / face' : 'selfie') . ')');
            }
            json_out(att_status($au));

        case 'ping':
            // A location point while punched in and the app is open. Ignored otherwise.
            need_post();
            $u = require_user();
            $open = q1('SELECT id, track FROM attendance WHERE user_id = ? AND out_at IS NULL ORDER BY id DESC LIMIT 1', [$u['id']]);
            if (!$open || !(int) $open['track'] || !is_numeric($b['lat'] ?? null) || !is_numeric($b['lng'] ?? null)) {
                json_out(['ok' => false]);
            }
            $last = q1('SELECT at FROM loc_points WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$u['id']]);
            if ($last && time() - strtotime($last['at']) < 50) {
                json_out(['ok' => true]);
            }
            insert('loc_points', ['user_id' => $u['id'], 'att_id' => $open['id'], 'lat' => (float) $b['lat'], 'lng' => (float) $b['lng'],
                'acc' => is_numeric($b['acc'] ?? null) ? (int) $b['acc'] : null, 'at' => now()]);
            json_out(['ok' => true]);

        case 'route':
            // The owner's map: the day's simplified route, check-in pins with notes, punch in/out and the latest position.
            $u = require_user();
            $uid = $u['role'] === 'manager' ? (int) ($_GET['user'] ?? 0) : (int) $u['id'];
            $day = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_GET['day'] ?? '')) ? $_GET['day'] : date('Y-m-d');
            $au = att_user($uid);
            require_once __DIR__ . '/field.php';
            $pins = [];
            foreach (visits_list(['role' => 'sales', 'id' => $uid], $day . ' 00:00:00', $day . ' 23:59:59') as $v) {
                if ($v['lat'] !== null) {
                    $pins[] = ['lat' => $v['lat'], 'lng' => $v['lng'], 'time' => substr($v['created_at'], 11, 5), 'title' => $v['name'], 'note' => $v['note'], 'kind' => 'visit'];
                }
            }
            foreach (q('SELECT in_at, out_at, in_lat, in_lng, out_lat, out_lng FROM attendance WHERE user_id = ? AND day = ?', [$uid, $day])->fetchAll() as $r) {
                if ($r['in_lat'] !== null) {
                    $pins[] = ['lat' => (float) $r['in_lat'], 'lng' => (float) $r['in_lng'], 'time' => substr($r['in_at'], 11, 5), 'title' => 'Punched in', 'note' => '', 'kind' => 'in'];
                }
                if ($r['out_lat'] !== null) {
                    $pins[] = ['lat' => (float) $r['out_lat'], 'lng' => (float) $r['out_lng'], 'time' => substr($r['out_at'], 11, 5), 'title' => 'Punched out', 'note' => '', 'kind' => 'out'];
                }
            }
            $last = q1('SELECT lat, lng, at FROM loc_points WHERE user_id = ? AND at BETWEEN ? AND ? ORDER BY id DESC LIMIT 1', [$uid, $day . ' 00:00:00', $day . ' 23:59:59']);
            $open = q1('SELECT id FROM attendance WHERE user_id = ? AND out_at IS NULL', [$uid]);
            json_out(['name' => $au['name'], 'day' => $day, 'route' => route_points($uid, $day), 'pins' => $pins,
                'now' => $last ? ['lat' => (float) $last['lat'], 'lng' => (float) $last['lng'], 'at' => $last['at'], 'live' => (bool) $open] : null]);

        case 'photo':
            require_manager();
            $r = q1('SELECT in_photo, out_photo FROM attendance WHERE id = ?', [(int) ($_GET['id'] ?? 0)]);
            json_out(['in' => $r['in_photo'] ?? null, 'out' => $r['out_photo'] ?? null]);

        case 'days':
            // The owner's list of punches for one executive (last 31 days), with how they punched in.
            require_manager();
            $au = att_user((int) ($_GET['user'] ?? 0));
            $rows = q('SELECT id, day, in_at, out_at, in_how, out_how, in_photo IS NOT NULL AS has_in, out_photo IS NOT NULL AS has_out FROM attendance WHERE user_id = ? AND day >= ? ORDER BY in_at DESC',
                [$au['id'], date('Y-m-d', time() - 31 * 86400)])->fetchAll();
            json_out(['name' => $au['name'], 'hours' => ['start' => $au['work_start'], 'end' => $au['work_end']], 'punches' => array_map(function ($r) {
                return ['id' => (int) $r['id'], 'day' => $r['day'], 'in_at' => $r['in_at'], 'out_at' => $r['out_at'], 'in_how' => $r['in_how'], 'out_how' => $r['out_how'],
                    'photo' => (bool) $r['has_in'] || (bool) $r['has_out']];
            }, $rows), 'leave_days' => (function () use ($au) {
                require_once __DIR__ . '/extras.php';
                return leave_on($au['id'], date('Y-m-d', time() - 31 * 86400), date('Y-m-d', time() + 60 * 86400))['days'];
            })()]);

        case 'hours_save':
            need_post();
            $me = require_manager();
            $uid = (int) ($b['user_id'] ?? 0);
            att_user($uid);
            $t = function ($v) { return preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) $v) ? $v : ''; };
            $days = implode(',', array_values(array_unique(array_filter(array_map('intval', (array) ($b['days'] ?? [])), function ($d) { return $d >= 1 && $d <= 7; }))));
            q('UPDATE users SET work_start = ?, work_end = ?, work_days = ?, track_every = ? WHERE id = ?',
                [$t($b['start'] ?? ''), $t($b['end'] ?? ''), $days, max(0, min(60, (int) ($b['track_every'] ?? 5))), $uid]);
            log_activity($me, 'attendance', 'Working hours changed');
            json_out(['ok' => true]);
    }
    fail('Unknown action.', 404);
}
