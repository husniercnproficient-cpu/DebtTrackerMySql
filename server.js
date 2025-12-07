require('dotenv').config(); // Load environment variables

const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const app = express();

app.use(express.json());

// Serve static files dari folder public
app.use(express.static(path.join(__dirname, 'public')));

// MySQL connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306
});

// Root route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// =====================
// CRUD DEBTS
// =====================

// GET all debts + cicilan
app.get('/api/debts', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.id AS debtId, d.namaAplikasi, d.jumlahPinjaman, d.jumlahTenor,
             c.id AS cicilanId, c.tanggal, c.jumlah AS cicilanJumlah
      FROM debts d
      LEFT JOIN cicilan c ON c.debt_id = d.id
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
      LEFT JOIN cicilan c ON c.debt_id = d.id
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

// POST new debt
app.post('/api/debts', async (req, res) => {
  const { namaAplikasi, jumlahPinjaman, jumlahTenor } = req.body;
  if (!namaAplikasi || !jumlahPinjaman || !jumlahTenor) {
    return res.status(400).json({ message: "Nama, jumlah pinjaman, dan tenor harus diisi" });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO debts (namaAplikasi, jumlahPinjaman, jumlahTenor) VALUES (?, ?, ?)',
      [namaAplikasi, jumlahPinjaman, jumlahTenor]
    );
    res.json({ id: result.insertId, namaAplikasi, jumlahPinjaman, jumlahTenor, cicilan: [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal menambahkan debt' });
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

// DELETE debt
app.delete('/api/debts/:id', async (req, res) => {
  const id = req.params.id;
  try {
    // Hapus cicilan terkait dulu
    await pool.query('DELETE FROM cicilan WHERE debt_id = ?', [id]);

    const [result] = await pool.query('DELETE FROM debts WHERE id = ?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Debt tidak ditemukan' });

    res.json({ message: 'Debt berhasil dihapus' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal menghapus debt' });
  }
});

// =====================
// CRUD CICILAN
// =====================

// POST cicilan
app.post('/api/debts/:id/cicilan', async (req, res) => {
  const id = req.params.id;
  const { tanggal, jumlah } = req.body;
  try {
    const [result] = await pool.query(
      'INSERT INTO cicilan (debt_id, tanggal, jumlah) VALUES (?, ?, ?)',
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
    const [result] = await pool.query('DELETE FROM cicilan WHERE id = ? AND debt_id = ?', [cicilanId, id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Cicilan tidak ditemukan' });
    res.json({ message: 'Cicilan berhasil dihapus' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Gagal menghapus cicilan' });
  }
});

// =====================
// Start server
// =====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
