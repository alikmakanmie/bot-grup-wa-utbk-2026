require('dotenv').config();
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { initDb, addRegistration, getBuildings, getMembersByBuilding, getRegistration } = require('./database.js');
const { extractUtbkInfo } = require('./groq.js');

let db;

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    console.log('SCAN THIS QR CODE TO LOGIN:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('UTBK Bot is ready! 🚀');
});

client.on('message_create', async (msg) => {
    try {
        if (!msg || !msg.from) return;

        let contact;
        try {
            contact = await msg.getContact();
        } catch (e) {
            contact = null;
        }

        const chat = await msg.getChat();
        const pushname = contact?.pushname || msg._data?.notifyName || 'Peserta';
        const body = (msg.body || '').trim();

        // LOGGING UNTUK DEBUG
        console.log(`[LOG] Pesan masuk dari ${pushname}: "${body}" (fromMe: ${msg.fromMe})`);

    // Abaikan jika pesan tersebut adalah balasan bot yang baru saja dikirim (mencegah loop)
    // Kecuali jika itu adalah command/media yang dikirim user sendiri
    if (msg.fromMe && !body.startsWith('!') && !msg.hasMedia) return;

    // 1. Handle Commands
    if (body === '!ping') {
        console.log('[LOG] Membalas !ping');
        return msg.reply('pong! 🏓 (Bot aktif)');
    }

    if (body === '!testreg') {
        console.log('[LOG] Memproses !testreg');
        await addRegistration(db, {
            whatsapp_id: msg.author || msg.from,
            name: pushname,
            gedung: 'Gedung Dekanat FT Lt. 1',
            sesi: '06:45 - 10:30 WIB',
            tanggal: '22-04-2026',
            ruang: 'Labor Komputer Elektronika 4'
        });
        return msg.reply('✅ *Gedung Dummy Terdaftar!* Sekarang coba ketik `!gedung`');
    }

    if (body.startsWith('!gedung')) {
        console.log('[LOG] Memproses !gedung');
        const buildings = await getBuildings(db);
        if (buildings.length === 0) {
            return msg.reply('❌ *Belum ada gedung yang terdaftar.* \n\nKirimkan foto jadwal UTBK kamu untuk mendaftar!');
        }

        const args = body.split(' ');
        if (args.length > 1 && !isNaN(args[1])) {
            const index = parseInt(args[1]) - 1;
            if (index >= 0 && index < buildings.length) {
                const targetGedung = buildings[index].gedung;
                const members = await getMembersByBuilding(db, targetGedung);
                
                let response = `📍 *Daftar Peserta di ${targetGedung}:* \n\n`;
                let mentions = [];

                for (let m of members) {
                    const contactId = m.whatsapp_id;
                    response += `👤 @${contactId.split('@')[0]}\n`;
                    response += `📅 ${m.tanggal} | ⏰ ${m.sesi}\n`;
                    response += `🚪 ${m.ruang}\n`;
                    response += `--------------------------\n`;
                    mentions.push(contactId);
                }

                response += `\n✨ *Total: ${members.length} orang*`;
                return chat.sendMessage(response, { mentions });
            }
        }

        let response = '🏢 *Daftar Gedung Terdaftar:* \n\n';
        buildings.forEach((b, index) => {
            response += `${index + 1}. *${b.gedung}* (Ketik: !gedung ${index + 1})\n`;
        });
        response += '\n💡 *Ketik !gedung [nomor] untuk tag semua orang di gedung tersebut!*';
        return msg.reply(response);
    }

    if (body.startsWith('!')) {
        const queryGedung = body.slice(1).toLowerCase();
        const buildings = await getBuildings(db);
        
        const match = buildings.find(b => b.gedung.toLowerCase().includes(queryGedung) || queryGedung.includes(b.gedung.toLowerCase()));
        
        if (match) {
            const members = await getMembersByBuilding(db, match.gedung);
            let response = `📍 *Anggota di ${match.gedung}:* \n\n`;
            
            members.forEach((m, index) => {
                response += `👤 *${m.name}*\n`;
                response += `📅 ${m.tanggal} | ⏰ ${m.sesi}\n`;
                response += `🚪 ${m.ruang}\n`;
                response += `--------------------------\n`;
            });
            
            response += `\n✨ *Semoga kalian bisa jadi teman seperjuangan!*`;
            return msg.reply(response);
        } else if (body !== '!gedung') {
            // Not a recognized building but is a command
            // We can ignore or give a hint
        }
    }

    // 2. Handle Image (Registration)
    if (msg.hasMedia && (msg.type === 'image')) {
        try {
            msg.reply('⏳ *Sedang membaca data jadwal UTBK kamu...*');
            
            const media = await msg.downloadMedia();
            const info = await extractUtbkInfo(media.data);
            const userId = msg.author || msg.from; // Use author for groups, from for private

            if (info && info.gedung && info.tanggal) {
                await addRegistration(db, {
                    whatsapp_id: userId,
                    name: pushname,
                    gedung: info.gedung,
                    sesi: info.sesi,
                    tanggal: info.tanggal,
                    ruang: info.ruang
                });

                let successMsg = `✅ *Pendaftaran Berhasil!* \n\n`;
                successMsg += `👤 *Nama:* ${pushname}\n`;
                successMsg += `🏢 *Gedung:* ${info.gedung}\n`;
                successMsg += `📅 *Tanggal:* ${info.tanggal}\n`;
                successMsg += `⏰ *Sesi:* ${info.sesi}\n`;
                successMsg += `🚪 *Ruang:* ${info.ruang}\n\n`;
                successMsg += `Sekarang kamu bisa cek teman senasib dengan command *!gedung* !`;
                
                return msg.reply(successMsg);
            } else {
                return msg.reply('❌ *Maaf, bot gagal membaca data dari gambar tersebut.* \n\nPastikan foto jadwal UTBK kamu terlihat jelas dan mencakup bagian Lokasi dan Jadwal.');
            }
        } catch (error) {
            console.error('Registration Error:', error);
            return msg.reply('⚠️ *Terjadi kesalahan saat memproses gambar.*');
        }
        }
    } catch (error) {
        console.error('[ERROR] Terjadi barusan:', error);
    }
});

// Start the bot
(async () => {
    try {
        db = await initDb();
        console.log('Database initialized! 📂');
        client.initialize();
    } catch (err) {
        console.error('FAILED TO START BOT:', err);
    }
})();
