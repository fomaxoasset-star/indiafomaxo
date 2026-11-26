<?php
// Database tables. Works on MySQL (Hostinger) and SQLite (local testing).

function schema_sql($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';

    return [
        "CREATE TABLE IF NOT EXISTS users (
            id $id,
            name VARCHAR(100) NOT NULL,
            username VARCHAR(50) NOT NULL UNIQUE,
            pass_hash VARCHAR(255) NOT NULL,
            role VARCHAR(10) NOT NULL DEFAULT 'staff',
            active TINYINT NOT NULL DEFAULT 1,
            created_at $dt NOT NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS tokens (
            id $id,
            user_id INT NOT NULL,
            token_hash CHAR(64) NOT NULL UNIQUE,
            expires_at $dt NOT NULL,
            created_at $dt NOT NULL,
            last_used $dt NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS login_attempts (
            id $id,
            ip VARCHAR(45) NOT NULL,
            created_at $dt NOT NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS products (
            id $id,
            name VARCHAR(120) NOT NULL,
            variant VARCHAR(60) NOT NULL DEFAULT '',
            sku VARCHAR(64) NOT NULL DEFAULT '',
            category VARCHAR(60) NOT NULL DEFAULT '',
            price INT NOT NULL DEFAULT 0,
            stock INT NOT NULL DEFAULT 0,
            low_at INT NOT NULL DEFAULT 5,
            active TINYINT NOT NULL DEFAULT 1,
            created_at $dt NOT NULL,
            updated_at $dt NOT NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS customers (
            id $id,
            phone VARCHAR(30) NOT NULL UNIQUE,
            name VARCHAR(100) NOT NULL DEFAULT '',
            created_at $dt NOT NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS sales (
            id $id,
            uuid CHAR(36) NOT NULL UNIQUE,
            receipt_no VARCHAR(20) NOT NULL,
            receipt_token CHAR(32) NOT NULL UNIQUE,
            user_id INT NOT NULL,
            customer_id INT NULL,
            subtotal INT NOT NULL,
            discount INT NOT NULL DEFAULT 0,
            vat INT NOT NULL DEFAULT 0,
            total INT NOT NULL,
            method VARCHAR(10) NOT NULL,
            status VARCHAR(12) NOT NULL,
            gateway_id VARCHAR(64) NULL,
            payment_ref VARCHAR(64) NOT NULL DEFAULT '',
            cash_given INT NULL,
            change_due INT NULL,
            note VARCHAR(255) NOT NULL DEFAULT '',
            offline TINYINT NOT NULL DEFAULT 0,
            created_at $dt NOT NULL,
            paid_at $dt NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS sale_items (
            id $id,
            sale_id INT NOT NULL,
            product_id INT NOT NULL,
            name VARCHAR(120) NOT NULL,
            variant VARCHAR(60) NOT NULL DEFAULT '',
            price INT NOT NULL,
            qty INT NOT NULL,
            line_total INT NOT NULL
        )$end",

        "CREATE TABLE IF NOT EXISTS stock_moves (
            id $id,
            product_id INT NOT NULL,
            user_id INT NOT NULL,
            qty_change INT NOT NULL,
            stock_after INT NOT NULL,
            reason VARCHAR(30) NOT NULL,
            note VARCHAR(255) NOT NULL DEFAULT '',
            sale_id INT NULL,
            created_at $dt NOT NULL
        )$end",

        "CREATE INDEX idx_sales_created ON sales (created_at)",
        // (multi-store tables are added by migrate() below)
        "CREATE INDEX idx_sales_status ON sales (status)",
        "CREATE INDEX idx_items_sale ON sale_items (sale_id)",
        "CREATE INDEX idx_moves_product ON stock_moves (product_id)",
        "CREATE INDEX idx_attempts_ip ON login_attempts (ip)",
    ];
}

const SCHEMA_VERSION = 14;

function schema_version()
{
    try {
        $r = q1("SELECT v FROM meta WHERE k = 'schema'");
        return $r ? (int) $r['v'] : 1;
    } catch (Throwable $e) {
        return 1;
    }
}

/** Upgrades an existing database to the newest layout. Safe to call on every request. */
function migrate()
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    if (schema_version() >= SCHEMA_VERSION || !is_installed()) {
        return;
    }
    $mysql = is_mysql();
    if ($mysql) {
        q("SELECT GET_LOCK('fomaxo_pos_in_migrate', 20)");
    }
    try {
        if (schema_version() < 2) {
            migrate_v2($mysql);
        }
        if (schema_version() < 3) {
            migrate_v3();
        }
        if (schema_version() < 7) {
            try_exec("ALTER TABLE customers ADD COLUMN email VARCHAR(120) NOT NULL DEFAULT ''");
        }
        if (schema_version() < 6) {
            try_exec('ALTER TABLE products ADD COLUMN price_lock TINYINT NOT NULL DEFAULT 0');
            try_exec("ALTER TABLE products ADD COLUMN image VARCHAR(160) NOT NULL DEFAULT ''");
            try_exec("ALTER TABLE sales ADD COLUMN coupon VARCHAR(30) NOT NULL DEFAULT ''");
            try_exec("ALTER TABLE sales ADD COLUMN coupon_label VARCHAR(80) NOT NULL DEFAULT ''");
            try_exec('ALTER TABLE sales ADD COLUMN coupon_disc INT NOT NULL DEFAULT 0');
            try_exec('ALTER TABLE sale_items ADD COLUMN free TINYINT NOT NULL DEFAULT 0');
            $mysql6 = is_mysql();
            $id6 = $mysql6 ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
            $end6 = $mysql6 ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
            $dt6 = $mysql6 ? 'DATETIME' : 'TEXT';
            db()->exec("CREATE TABLE IF NOT EXISTS coupons (
                id $id6,
                code VARCHAR(30) NOT NULL UNIQUE,
                kind VARCHAR(5) NOT NULL DEFAULT 'pct',
                amount INT NOT NULL DEFAULT 0,
                min_order INT NOT NULL DEFAULT 0,
                free_product_id INT NULL,
                ends $dt6 NULL,
                max_uses INT NULL,
                store_id INT NULL,
                active TINYINT NOT NULL DEFAULT 1,
                note VARCHAR(120) NOT NULL DEFAULT '',
                created_at $dt6 NOT NULL
            )$end6");
            if (schema_version() < 5) {
                q("DELETE FROM meta WHERE k = 'web_sync_at'");
            }
            q("DELETE FROM meta WHERE k = 'schema'");
            q("INSERT INTO meta (k, v) VALUES ('schema', '6')");
        }
        if (schema_version() < 7) {
            q("DELETE FROM meta WHERE k = 'schema'");
            q("INSERT INTO meta (k, v) VALUES ('schema', '7')");
        }
        if (schema_version() < 8) {
            // Receipt numbers in order per store: FMXIN-<store code>-10000, 10001, ...
            try_exec("ALTER TABLE stores ADD COLUMN code VARCHAR(8) NOT NULL DEFAULT ''");
            db()->exec('CREATE TABLE IF NOT EXISTS receipt_seq (store_id INT NOT NULL PRIMARY KEY, last INT NOT NULL)' . ($mysql ? ' ENGINE=InnoDB' : ''));
            q("DELETE FROM meta WHERE k = 'schema'");
            q("INSERT INTO meta (k, v) VALUES ('schema', '8')");
        }
        if (schema_version() < 9) {
            migrate_v9($mysql);
        }
        if (schema_version() < 10) {
            migrate_v10($mysql);
        }
        if (schema_version() < 11) {
            migrate_v11($mysql);
        }
        if (schema_version() < 12) {
            migrate_v12($mysql);
        }
        if (schema_version() < 13) {
            migrate_v13($mysql);
        }
        if (schema_version() < 14) {
            migrate_v14($mysql);
        }
        if (schema_version() < 5) {
            try_exec('ALTER TABLE products ADD COLUMN price_lock TINYINT NOT NULL DEFAULT 0');
            try_exec("ALTER TABLE products ADD COLUMN image VARCHAR(160) NOT NULL DEFAULT ''");
            q("DELETE FROM meta WHERE k = 'schema'");
            q("INSERT INTO meta (k, v) VALUES ('schema', '5')");
            q("DELETE FROM meta WHERE k = 'web_sync_at'"); // pick up product photos on the next sync
        }
        if (schema_version() < 4) {
            try_exec('ALTER TABLE products ADD COLUMN price_lock TINYINT NOT NULL DEFAULT 0');
            q("DELETE FROM meta WHERE k = 'schema'");
            q("INSERT INTO meta (k, v) VALUES ('schema', '4')");
        }
        // First time: bring in the real product list from fomaxo.in (only if nothing was set up by hand).
        // The Sync button on Stock (and the 10-minute auto sync) do it any time later.
        if (!q1("SELECT id FROM products WHERE sku <> '' LIMIT 1")) {
            require_once __DIR__ . '/webimport.php';
            try {
                import_web_products();
            } catch (Throwable $e) {
                error_log('FOMAXO POS India: first product import skipped: ' . $e->getMessage());
            }
        }
    } finally {
        if ($mysql) {
            q("SELECT RELEASE_LOCK('fomaxo_pos_in_migrate')");
        }
    }
}

function try_exec($sql)
{
    try {
        db()->exec($sql);
    } catch (PDOException $e) {
        // already there (column / index / table) - fine
    }
}

// Version 2: several stores, each with its own stock.
function migrate_v2($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    db()->exec("CREATE TABLE IF NOT EXISTS meta (k VARCHAR(40) NOT NULL PRIMARY KEY, v VARCHAR(255) NOT NULL)$end");
    db()->exec("CREATE TABLE IF NOT EXISTS stores (
        id $id,
        name VARCHAR(80) NOT NULL,
        address VARCHAR(255) NOT NULL DEFAULT '',
        phone VARCHAR(40) NOT NULL DEFAULT '',
        active TINYINT NOT NULL DEFAULT 1,
        created_at $dt NOT NULL
    )$end");
    db()->exec("CREATE TABLE IF NOT EXISTS product_stock (
        id $id,
        product_id INT NOT NULL,
        store_id INT NOT NULL,
        stock INT NOT NULL DEFAULT 0,
        UNIQUE (product_id, store_id)
    )$end");
    db()->exec("CREATE TABLE IF NOT EXISTS activity (
        id $id,
        user_id INT NOT NULL,
        store_id INT NULL,
        action VARCHAR(30) NOT NULL,
        detail VARCHAR(255) NOT NULL DEFAULT '',
        ref VARCHAR(40) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_activity_created ON activity (created_at)');
    try_exec('CREATE INDEX idx_activity_user ON activity (user_id)');
    try_exec('ALTER TABLE sales ADD COLUMN store_id INT NULL');
    try_exec('ALTER TABLE stock_moves ADD COLUMN store_id INT NULL');
    try_exec('ALTER TABLE users ADD COLUMN store_id INT NULL');
    try_exec('CREATE INDEX idx_sales_store ON sales (store_id)');

    $main = q1('SELECT id FROM stores ORDER BY id LIMIT 1');
    $mainId = $main ? (int) $main['id'] : insert('stores', [
        'name' => 'Main store',
        'address' => (string) cfg('store_address', ''),
        'phone' => (string) cfg('store_phone', ''),
        'active' => 1,
        'created_at' => now(),
    ]);
    // Everything recorded so far belongs to the main store.
    q('INSERT INTO product_stock (product_id, store_id, stock)
       SELECT p.id, ?, p.stock FROM products p
       WHERE NOT EXISTS (SELECT 1 FROM product_stock s WHERE s.product_id = p.id AND s.store_id = ?)', [$mainId, $mainId]);
    q('UPDATE sales SET store_id = ? WHERE store_id IS NULL', [$mainId]);
    q('UPDATE stock_moves SET store_id = ? WHERE store_id IS NULL', [$mainId]);
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '2')");
}

// Version 3: details for the website-style receipt (fragrance family, crossed-out price).
function migrate_v3()
{
    try_exec("ALTER TABLE products ADD COLUMN family VARCHAR(80) NOT NULL DEFAULT ''");
    try_exec('ALTER TABLE products ADD COLUMN compare_at INT NOT NULL DEFAULT 0');
    try_exec('ALTER TABLE sale_items ADD COLUMN was INT NULL');
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '3')");
    q("DELETE FROM meta WHERE k = 'web_sync_at'"); // fetch the family and original prices on the next sync
}

// Version 9: sales executives - who made the sale, their commission, deal prices, customer feedback and follow-up calls.
function migrate_v9($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    try_exec('ALTER TABLE users ADD COLUMN commission_bp INT NOT NULL DEFAULT 0'); // 250 = 2.5% of each sale
    try_exec('ALTER TABLE users ADD COLUMN month_target INT NOT NULL DEFAULT 0');  // paise
    try_exec("ALTER TABLE users ADD COLUMN area VARCHAR(120) NOT NULL DEFAULT ''");  // the places this exec covers
    try_exec('ALTER TABLE customers ADD COLUMN exec_id INT NULL');                  // the client's own sales executive
    try_exec("ALTER TABLE customers ADD COLUMN area VARCHAR(80) NOT NULL DEFAULT ''");
    try_exec('CREATE INDEX idx_customers_exec ON customers (exec_id)');
    try_exec('ALTER TABLE sales ADD COLUMN exec_id INT NULL');
    try_exec('ALTER TABLE sales ADD COLUMN commission INT NOT NULL DEFAULT 0');    // paise, fixed when the sale is made
    try_exec('CREATE INDEX idx_sales_exec ON sales (exec_id)');
    try_exec('ALTER TABLE sale_items ADD COLUMN list_price INT NULL');             // set when a deal price was used
    db()->exec("CREATE TABLE IF NOT EXISTS feedback (
        id $id,
        sale_id INT NULL,
        customer_id INT NULL,
        exec_id INT NULL,
        user_id INT NOT NULL,
        store_id INT NULL,
        rating TINYINT NOT NULL,
        comment VARCHAR(255) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_feedback_sale ON feedback (sale_id)');
    db()->exec("CREATE TABLE IF NOT EXISTS followups (
        id $id,
        owner_id INT NOT NULL,
        created_by INT NOT NULL,
        store_id INT NULL,
        customer_id INT NULL,
        sale_id INT NULL,
        name VARCHAR(100) NOT NULL DEFAULT '',
        phone VARCHAR(30) NOT NULL DEFAULT '',
        due $dt NOT NULL,
        reason VARCHAR(255) NOT NULL DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'open',
        tries INT NOT NULL DEFAULT 0,
        outcome VARCHAR(255) NOT NULL DEFAULT '',
        created_at $dt NOT NULL,
        closed_at $dt NULL
    )$end");
    try_exec('CREATE INDEX idx_followups_owner ON followups (owner_id, status)');
    // The price agreed with a client for a product: filled in by itself the next time that client buys it.
    db()->exec("CREATE TABLE IF NOT EXISTS client_prices (
        id $id,
        customer_id INT NOT NULL,
        product_id INT NOT NULL,
        price INT NOT NULL,
        user_id INT NOT NULL,
        updated_at $dt NOT NULL,
        UNIQUE (customer_id, product_id)
    )$end");
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '9')");
}

// Version 10: the owner's rules for sales executives - commission per product, how far below list price
// each executive (and each product) may go, and price approvals asked from a manager.
function migrate_v10($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    try_exec('ALTER TABLE users ADD COLUMN max_below_bp INT NULL');          // 1000 = at most 10% below list; NULL = no limit
    try_exec("ALTER TABLE products ADD COLUMN com_kind VARCHAR(4) NOT NULL DEFAULT ''"); // '' = executive's own %, 'pct', 'amt'
    try_exec('ALTER TABLE products ADD COLUMN com_val INT NOT NULL DEFAULT 0');           // basis points or paise per item
    try_exec('ALTER TABLE products ADD COLUMN max_below_bp INT NULL');
    db()->exec("CREATE TABLE IF NOT EXISTS price_requests (
        id $id,
        user_id INT NOT NULL,
        product_id INT NOT NULL,
        customer_name VARCHAR(100) NOT NULL DEFAULT '',
        customer_phone VARCHAR(30) NOT NULL DEFAULT '',
        list_price INT NOT NULL,
        price INT NOT NULL,
        note VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(10) NOT NULL DEFAULT 'pending',
        decided_by INT NULL,
        decided_at $dt NULL,
        used TINYINT NOT NULL DEFAULT 0,
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_price_requests_status ON price_requests (status)');
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '10')");
}

// v11: live chat between each sales executive and the managers (one conversation per executive; every manager sees it)
function migrate_v11($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    db()->exec("CREATE TABLE IF NOT EXISTS chat_messages (
        id $id,
        exec_id INT NOT NULL,
        from_id INT NOT NULL,
        body VARCHAR(1000) NOT NULL DEFAULT '',
        customer_id INT NULL,
        sale_id INT NULL,
        read_exec TINYINT NOT NULL DEFAULT 0,
        read_mgr TINYINT NOT NULL DEFAULT 0,
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_chat_exec ON chat_messages (exec_id, id)');
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '11')");
}

// v12: field sales tools: visit check-in, leads, quotations, money owed (collections), commission payouts
function migrate_v12($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    $txt = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    db()->exec("CREATE TABLE IF NOT EXISTS visits (
        id $id,
        user_id INT NOT NULL,
        customer_id INT NULL,
        lead_id INT NULL,
        name VARCHAR(100) NOT NULL DEFAULT '',
        lat DOUBLE NULL,
        lng DOUBLE NULL,
        acc INT NULL,
        note VARCHAR(300) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_visits_user ON visits (user_id, created_at)');
    db()->exec("CREATE TABLE IF NOT EXISTS leads (
        id $id,
        name VARCHAR(100) NOT NULL DEFAULT '',
        phone VARCHAR(30) NOT NULL DEFAULT '',
        area VARCHAR(80) NOT NULL DEFAULT '',
        source VARCHAR(40) NOT NULL DEFAULT '',
        note VARCHAR(500) NOT NULL DEFAULT '',
        status VARCHAR(10) NOT NULL DEFAULT 'new',
        exec_id INT NULL,
        created_by INT NOT NULL,
        customer_id INT NULL,
        created_at $dt NOT NULL,
        updated_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_leads_exec ON leads (exec_id, status)');
    db()->exec("CREATE TABLE IF NOT EXISTS quotes (
        id $id,
        quote_no VARCHAR(20) NOT NULL DEFAULT '',
        user_id INT NOT NULL,
        exec_id INT NULL,
        customer_id INT NULL,
        name VARCHAR(100) NOT NULL DEFAULT '',
        phone VARCHAR(30) NOT NULL DEFAULT '',
        items $txt NOT NULL,
        subtotal INT NOT NULL DEFAULT 0,
        discount INT NOT NULL DEFAULT 0,
        vat INT NOT NULL DEFAULT 0,
        total INT NOT NULL DEFAULT 0,
        note VARCHAR(300) NOT NULL DEFAULT '',
        valid_until VARCHAR(10) NOT NULL DEFAULT '',
        status VARCHAR(10) NOT NULL DEFAULT 'open',
        sale_id INT NULL,
        store_id INT NULL,
        token VARCHAR(32) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    db()->exec("CREATE TABLE IF NOT EXISTS dues (
        id $id,
        customer_id INT NOT NULL,
        exec_id INT NULL,
        created_by INT NOT NULL,
        sale_id INT NULL,
        amount INT NOT NULL,
        paid INT NOT NULL DEFAULT 0,
        due_date VARCHAR(10) NOT NULL,
        note VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(10) NOT NULL DEFAULT 'open',
        reminded INT NOT NULL DEFAULT 0,
        reminded_at $dt NULL,
        created_at $dt NOT NULL,
        closed_at $dt NULL
    )$end");
    try_exec('CREATE INDEX idx_dues_exec ON dues (exec_id, status)');
    db()->exec("CREATE TABLE IF NOT EXISTS due_payments (
        id $id,
        due_id INT NOT NULL,
        amount INT NOT NULL,
        method VARCHAR(10) NOT NULL DEFAULT 'cash',
        user_id INT NOT NULL,
        created_at $dt NOT NULL
    )$end");
    db()->exec("CREATE TABLE IF NOT EXISTS commission_payouts (
        id $id,
        user_id INT NOT NULL,
        month VARCHAR(7) NOT NULL,
        amount INT NOT NULL,
        note VARCHAR(100) NOT NULL DEFAULT '',
        paid_by INT NOT NULL,
        paid_at $dt NOT NULL,
        UNIQUE (user_id, month)
    )$end");
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '12')");
}

// v13: attendance (working hours, punch in/out with fingerprint / face unlock or a selfie) and location while punched in
function migrate_v13($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    $txt = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    try_exec("ALTER TABLE users ADD COLUMN work_start VARCHAR(5) NOT NULL DEFAULT ''");   // '09:30'; empty = no fixed hours
    try_exec("ALTER TABLE users ADD COLUMN work_end VARCHAR(5) NOT NULL DEFAULT ''");
    try_exec("ALTER TABLE users ADD COLUMN work_days VARCHAR(20) NOT NULL DEFAULT '1,2,3,4,5,6'"); // 1 = Monday ... 7 = Sunday
    try_exec('ALTER TABLE users ADD COLUMN track_every INT NOT NULL DEFAULT 5');            // minutes between location points; 0 = off
    db()->exec("CREATE TABLE IF NOT EXISTS attendance (
        id $id,
        user_id INT NOT NULL,
        day VARCHAR(10) NOT NULL,
        in_at $dt NOT NULL,
        out_at $dt NULL,
        in_how VARCHAR(10) NOT NULL DEFAULT '',
        out_how VARCHAR(10) NOT NULL DEFAULT '',
        in_lat DOUBLE NULL, in_lng DOUBLE NULL,
        out_lat DOUBLE NULL, out_lng DOUBLE NULL,
        in_photo $txt NULL,
        out_photo $txt NULL,
        track TINYINT NOT NULL DEFAULT 0
    )$end");
    try_exec('CREATE INDEX idx_attendance_user ON attendance (user_id, day)');
    db()->exec("CREATE TABLE IF NOT EXISTS passkeys (
        id $id,
        user_id INT NOT NULL,
        cred_id VARCHAR(255) NOT NULL UNIQUE,
        pubkey TEXT NOT NULL,
        sign_count INT NOT NULL DEFAULT 0,
        created_at $dt NOT NULL
    )$end");
    db()->exec("CREATE TABLE IF NOT EXISTS loc_points (
        id $id,
        user_id INT NOT NULL,
        att_id INT NOT NULL,
        lat DOUBLE NOT NULL,
        lng DOUBLE NOT NULL,
        acc INT NULL,
        at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_loc_user ON loc_points (user_id, at)');
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '13')");
}

// v14: leave requests, expense claims (bill photo, added to the payout sheet), shareable product catalogues
function migrate_v14($mysql)
{
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $dt = $mysql ? 'DATETIME' : 'TEXT';
    $txt = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    db()->exec("CREATE TABLE IF NOT EXISTS leaves (
        id $id,
        user_id INT NOT NULL,
        from_day VARCHAR(10) NOT NULL,
        to_day VARCHAR(10) NOT NULL,
        kind VARCHAR(10) NOT NULL DEFAULT 'leave',
        reason VARCHAR(300) NOT NULL DEFAULT '',
        status VARCHAR(10) NOT NULL DEFAULT 'pending',
        decided_by INT NULL,
        decided_at $dt NULL,
        reply VARCHAR(300) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_leaves_user ON leaves (user_id, from_day)');
    db()->exec("CREATE TABLE IF NOT EXISTS expenses (
        id $id,
        user_id INT NOT NULL,
        day VARCHAR(10) NOT NULL,
        kind VARCHAR(10) NOT NULL DEFAULT 'fuel',
        amount INT NOT NULL,
        km INT NULL,
        note VARCHAR(300) NOT NULL DEFAULT '',
        photo $txt NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'pending',
        decided_by INT NULL,
        decided_at $dt NULL,
        reply VARCHAR(300) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE INDEX idx_exp_user ON expenses (user_id, day)');
    db()->exec("CREATE TABLE IF NOT EXISTS catalogs (
        id $id,
        token VARCHAR(32) NOT NULL,
        user_id INT NOT NULL,
        exec_id INT NULL,
        customer_id INT NULL,
        store_id INT NULL,
        name VARCHAR(100) NOT NULL DEFAULT '',
        phone VARCHAR(30) NOT NULL DEFAULT '',
        items $txt NOT NULL,
        note VARCHAR(300) NOT NULL DEFAULT '',
        created_at $dt NOT NULL
    )$end");
    try_exec('CREATE UNIQUE INDEX idx_catalog_token ON catalogs (token)');
    q("DELETE FROM meta WHERE k = 'schema'");
    q("INSERT INTO meta (k, v) VALUES ('schema', '14')");
}

