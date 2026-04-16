const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

async function initDb() {
    const db = await open({
        filename: './database.sqlite',
        driver: sqlite3.Database
    });

    await db.exec(`
        CREATE TABLE IF NOT EXISTS registrations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            whatsapp_id TEXT UNIQUE,
            name TEXT,
            gedung TEXT,
            sesi TEXT,
            tanggal TEXT,
            ruang TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    return db;
}

async function addRegistration(db, data) {
    const { whatsapp_id, name, gedung, sesi, tanggal, ruang } = data;
    return await db.run(
        `INSERT OR REPLACE INTO registrations (whatsapp_id, name, gedung, sesi, tanggal, ruang) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [whatsapp_id, name, gedung, sesi, tanggal, ruang]
    );
}

async function getBuildings(db) {
    return await db.all('SELECT DISTINCT gedung FROM registrations ORDER BY gedung ASC');
}

async function getMembersByBuilding(db, gedung) {
    return await db.all('SELECT whatsapp_id, name, sesi, tanggal, ruang FROM registrations WHERE gedung = ? ORDER BY tanggal, sesi ASC', [gedung]);
}

async function getRegistration(db, whatsapp_id) {
    return await db.get('SELECT * FROM registrations WHERE whatsapp_id = ?', [whatsapp_id]);
}

module.exports = { initDb, addRegistration, getBuildings, getMembersByBuilding, getRegistration };
