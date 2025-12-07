const express = require('express');
const mysql = require('mysql2/promise');
const app = express();

app.use(express.json());

// Serve file statis (opsional, kalau ada index.html di folder public)
app.use(express.static('public'));

// MySQL connection pool
const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: 'password',
  database: 'mydb'
});

// Root route
app.get('/', (req, res) => {
  res.send('Server berjalan! Gunakan /api/debts untuk mengakses data.');
});

// GET all debts + cicilan (LEFT JOIN)
app.get('/api/debts', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.id AS debtId, d.namaAplikasi, d.jumlahPinjaman, d.jumlahTenor,
             c.id AS cicilanId, c.tanggal, c.jumlah AS cicilanJumlah
      FROM debts d
      LEFT JOIN cicilan c ON c.debtId = d.id
      ORDER BY d.id, c.id
    `);

    const debtsMap = new Map();
    rows.forEach(r => {
      if (!debtsMap.has(r.debtId)) {
        debtsMap.set(r.debtId, {
          id: r.debtId,
          namaAplikasi: r.namaAplikasi,
          jumlahPinjaman: r.jumlahPinjaman,
          jumlahTenor: r.jumlahTenor,
          cicilan: []
        });
      }
      if (r.cicilanId) {
        debtsMap.get(r.debtId).cicilan.push({
          id: r.cicilanId,
          tanggal: r.tanggal,
          jumlah: r.cicilanJumlah
        });
      }
    });

    res.json(Array.from(debtsMap.values()));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET debt by ID
app.get('/api/debts/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await pool.query(`
      SELECT d.id AS debtId, d.namaAplikasi, d.jumlahPinjaman, d.jumlahTenor,
             c.id AS cicilanId, c.tanggal, c.jumlah AS cicilanJumlah
      FROM debts d
      LEFT JOIN cicilan c ON c.debtId = d.id
      WHERE d.id = ?
      ORDER BY c.id
    `, [id]);

    if (rows.length === 0) return res.status(404).json({ message: "Debt tidak ditemukan" });

    const debt = {
      id: rows[0].debtId,
      namaAplikasi: rows[0].namaAplikasi,
      jumlahPinjaman: rows[0].jumlahPinjaman,
      jumlahTenor: rows[0].jumlahTenor,
      cicilan: []
    };

    rows.forEach(r => {
      if (r.cicilanId) {
        debt.cicilan.push({
          id: r.cicilanId,
          tanggal: r.tanggal,
          jumlah: r.cicilanJumlah
        });
      }
    });

    res.json(debt);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST cicilan
app.post('/api/debts/:id/cicilan', async (req, res) => {
  const id = req.params.id;
  const { tanggal, jumlah } = req.body;
  try {
    const [result] = await pool.query(
      'INSERT INTO cicilan (debtId, tanggal, jumlah) VALUES (?, ?, ?)',
      [id, tanggal, jumlah]
    );
    res.json({ id: result.insertId, tanggal, jumlah });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal menambahkan cicilan' });
  }
});

// DELETE cicilan
app.delete('/api/debts/:id/cicilan/:cicilanId', async (req, res) => {
  const { id, cicilanId } = req.params;
  try {
    const [result] = await pool.query('DELETE FROM cicilan WHERE id = ? AND debtId = ?', [cicilanId, id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Cicilan tidak ditemukan' });
    res.json({ message: 'Cicilan berhasil dihapus' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal menghapus cicilan' });
  }
});

// PUT update debt
app.put('/api/debts/:id', async (req, res) => {
  const id = req.params.id;
  const { jumlahPinjaman, jumlahTenor } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE debts SET jumlahPinjaman = ?, jumlahTenor = ? WHERE id = ?',
      [jumlahPinjaman, jumlahTenor, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Debt tidak ditemukan' });
    res.json({ message: 'Debt berhasil diupdate' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal update debt' });
  }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
