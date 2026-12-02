import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import cors from 'cors';
import express from 'express';
import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import nodemailer from 'nodemailer';
import Stripe from 'stripe';

const app = express();
let databaseReady = false;
let preparingDatabase = false;
const useDatabaseSsl = process.env.DB_SSL === 'true';
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'joyeria_ito', waitForConnections: true,
  // TiDB Cloud requiere TLS; local sigue funcionando sin esta variable.
  ...(useDatabaseSsl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {})
});
const jwtSecret = process.env.JWT_SECRET || 'solo-para-desarrollo-local';
const configuredOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const renderFrontend = /^https:\/\/joyeria-ito(?:-[a-z0-9]+)?\.onrender\.com$/i;

app.use(cors({
  origin(origin, callback) {
    const allowed = !origin || configuredOrigins.includes(origin) || renderFrontend.test(origin)
      || origin === 'http://localhost:4200' || origin === 'http://127.0.0.1:4200';
    callback(allowed ? null : new Error('Origen no autorizado por CORS.'), allowed);
  }
}));
app.use(express.json());

async function prepareDatabase() {
  if (preparingDatabase || databaseReady) return;
  preparingDatabase = true;
  try {
    await ensureDevelopmentSchema();
    databaseReady = true;
    console.log('Base de datos lista.');
  } catch (error) {
    console.error('No se pudo preparar la base de datos; se reintentará:', error.message);
  } finally {
    preparingDatabase = false;
  }
}

function tokenFor(user) { return jwt.sign({ id: user.id, role: user.role, name: user.name }, jwtSecret, { expiresIn: '8h' }); }
function cleanUser(row) { return { id: row.id, name: row.name, email: row.email, role: row.role }; }
function authenticate(req, res, next) {
  const value = req.headers.authorization || '';
  const token = value.startsWith('Bearer ') ? value.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Inicia sesión para continuar.' });
  try { req.user = jwt.verify(token, jwtSecret); next(); }
  catch { res.status(401).json({ message: 'Tu sesión expiró. Inicia sesión de nuevo.' }); }
}
function adminOnly(req, res, next) {
  if (req.user?.role !== 'ADMIN') return res.status(403).json({ message: 'Solo el administrador puede realizar esta acción.' });
  next();
}
function validPassword(password) { return /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password); }
async function hasColumn(table, column) {
  const [rows] = await pool.query(`SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column]);
  return rows.length > 0;
}
async function hasIndex(table, index) {
  const [rows] = await pool.query(`SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?`, [table, index]);
  return rows.length > 0;
}
async function ensureDevelopmentSchema() {
  // Mantiene la base local compatible cuando se agregan módulos sin perder datos existentes.
  if (!(await hasColumn('users', 'phone'))) await pool.query('ALTER TABLE users ADD COLUMN phone CHAR(10) NULL UNIQUE AFTER email');
  if (!(await hasColumn('orders', 'payment_session_id'))) await pool.query('ALTER TABLE orders ADD COLUMN payment_session_id VARCHAR(255) NULL AFTER status');
  if (!(await hasIndex('orders', 'orders_payment_session_id_unique'))) await pool.query('CREATE UNIQUE INDEX orders_payment_session_id_unique ON orders (payment_session_id)');
  if (!(await hasColumn('orders', 'payment_status'))) await pool.query("ALTER TABLE orders ADD COLUMN payment_status VARCHAR(30) NOT NULL DEFAULT 'PENDING' AFTER payment_session_id");
  await pool.query("ALTER TABLE orders MODIFY status ENUM('PENDING','CONFIRMED','CANCELLED') NOT NULL DEFAULT 'PENDING'");
  await pool.query(`CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
}
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('Stripe no está configurado. Agrega STRIPE_SECRET_KEY en backend/.env.');
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}
function productErrors(body) {
  const errors = {};
  if (!body.name?.trim()) errors.name = 'El nombre es obligatorio.';
  if (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0) errors.price = 'Ingresa un precio mayor a cero.';
  if (!Number.isInteger(Number(body.stock)) || Number(body.stock) < 0) errors.stock = 'El stock debe ser un entero igual o mayor a cero.';
  if (!Number.isInteger(Number(body.categoryId))) errors.categoryId = 'Selecciona una categoría.';
  if (!body.imageUrl?.trim()) errors.imageUrl = 'La imagen es obligatoria.';
  return errors;
}

app.get('/api/health', (_, res) => res.status(databaseReady ? 200 : 503).json({ message: databaseReady ? 'API Joyeria ITO activa' : 'API iniciada; esperando conexión con la base de datos.' }));
app.use('/api', (req, res, next) => {
  if (!databaseReady) return res.status(503).json({ message: 'La base de datos se está reconectando. Intenta de nuevo en unos segundos.' });
  next();
});
app.get('/api/categories', async (_, res) => { try { const [rows] = await pool.query('SELECT id, name FROM categories ORDER BY name'); res.json(rows); } catch (error) { console.error(error); res.status(500).json({ message: 'No se pudieron cargar las categorías. Revisa la base de datos configurada.' }); } });
app.get('/api/images/search', async (req, res) => {
  const query = String(req.query.query || 'joyeria').trim();
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return res.json({ images: [] });
  try {
    const response = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=8&orientation=squarish`, { headers: { Authorization: `Client-ID ${key}` } });
    if (!response.ok) throw new Error('Unsplash no respondió correctamente.');
    const data = await response.json();
    res.json({ images: data.results.map(item => ({ id: item.id, url: `${item.urls.regular}&auto=format&fit=crop&w=900&q=85`, alt: item.alt_description || query })) });
  } catch (error) { res.status(502).json({ message: error.message || 'No fue posible buscar imágenes.' }); }
});
app.get('/api/products', async (req, res) => {
  const { search = '', category = '' } = req.query;
  const [rows] = await pool.query(`SELECT p.id,p.name,p.description,p.price,p.stock,p.image_url AS imageUrl,p.category_id AS categoryId,c.name AS category
    FROM products p JOIN categories c ON c.id=p.category_id
    WHERE p.active=1 AND (p.name LIKE ? OR p.description LIKE ?) AND (?='' OR p.category_id=?) ORDER BY p.created_at DESC`,
    [`%${search}%`, `%${search}%`, String(category), Number(category) || 0]);
  res.json(rows);
});
app.get('/api/products/:id', async (req, res) => { const [rows] = await pool.query(`SELECT p.id,p.name,p.description,p.price,p.stock,p.image_url AS imageUrl,p.category_id AS categoryId,c.name AS category FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=? AND p.active=1`, [req.params.id]); rows[0] ? res.json(rows[0]) : res.status(404).json({ message: 'Producto no encontrado.' }); });

app.post('/api/auth/register', async (req, res) => {
  const { name = '', email = '', password = '', phone = '' } = req.body;
  const errors = {};
  if (name.trim().length < 3) errors.name = 'Escribe tu nombre completo.';
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Ingresa un correo válido.';
  if (!validPassword(password)) errors.password = 'La contraseña necesita al menos 8 caracteres, una letra y un número.';
  if (phone && !/^\d{10}$/.test(phone)) errors.phone = 'El número debe tener 10 dígitos.';
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Revisa los datos.', errors });
  const [existing] = await pool.query('SELECT id FROM users WHERE email=?', [email.toLowerCase()]);
  if (existing.length) return res.status(409).json({ message: 'Este correo ya tiene una cuenta.' });
  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.query("INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,'CLIENT')", [name.trim(), email.toLowerCase(), phone || null, hash]);
  const user = { id: result.insertId, name: name.trim(), email: email.toLowerCase(), role: 'CLIENT' };
  res.status(201).json({ message: 'Cuenta creada correctamente.', user, token: tokenFor(user) });
});
app.post('/api/auth/login', async (req, res) => {
  const { email = '', password = '' } = req.body;
  if (!email || !password) return res.status(422).json({ message: 'Correo y contraseña son obligatorios.' });
  const [rows] = await pool.query('SELECT * FROM users WHERE email=?', [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ message: 'Correo o contraseña incorrectos.' });
  res.json({ message: 'Inicio de sesión correcto.', user: cleanUser(user), token: tokenFor(user) });
});
app.post('/api/auth/forgot-password', async (req, res) => {
  const { email = '', method = 'email', phone = '' } = req.body;
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(422).json({ message: 'Ingresa un correo válido.' });
  if (!['email', 'whatsapp'].includes(method)) return res.status(422).json({ message: 'Selecciona correo o WhatsApp.' });
  if (method === 'whatsapp' && !/^\d{10}$/.test(phone)) return res.status(422).json({ message: 'El número de WhatsApp debe tener 10 dígitos.' });
  const [rows] = await pool.query('SELECT id,name,email,phone FROM users WHERE email=?', [email.toLowerCase()]);
  const user = rows[0];
  if (!user) return res.status(404).json({ message: 'No encontramos una cuenta con ese correo.' });
  if (method === 'whatsapp' && user.phone !== phone) return res.status(422).json({ message: 'El número no coincide con la cuenta.' });
  const token = crypto.randomBytes(32).toString('hex'); const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await pool.query('DELETE FROM password_reset_tokens WHERE user_id=?', [user.id]);
  await pool.query('INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,DATE_ADD(NOW(), INTERVAL 30 MINUTE))', [user.id, tokenHash]);
  const link = `${process.env.RESET_URL || 'http://localhost:4200/reset-password'}?token=${token}&email=${encodeURIComponent(user.email)}`;
  const returnDevelopmentLink = process.env.RETURN_DEVELOPMENT_RESET_LINK === 'true';
  try {
    if (method === 'email' && process.env.SMTP_HOST) {
      const mailer = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', auth: { user: process.env.SMTP_USER, pass: (process.env.SMTP_PASS || '').replace(/\s/g, '') }, tls: { minVersion: 'TLSv1.2' } });
      await mailer.verify();
      await mailer.sendMail({ from: process.env.MAIL_FROM, to: user.email, subject: 'Recupera tu contraseña de Brillo ITO', text: `Hola ${user.name}. Abre este enlace para cambiar tu contraseña: ${link}` });
    } else if (method === 'whatsapp' && process.env.GREEN_API_INSTANCE_ID && process.env.GREEN_API_TOKEN) {
      const greenApiUrl = (process.env.GREEN_API_URL || process.env.GREEN_API_UR || 'https://api.green-api.com').replace(/\/$/, '');
      const response = await fetch(`${greenApiUrl}/waInstance${process.env.GREEN_API_INSTANCE_ID}/sendMessage/${process.env.GREEN_API_TOKEN}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId: `52${phone}@c.us`, message: `Brillo ITO: restablece tu contraseña aquí: ${link}` }) });
      if (!response.ok) throw new Error('Green API no pudo enviar el mensaje.');
    } else if (!returnDevelopmentLink) throw new Error('El canal de recuperación no está configurado.');
    res.json({ message: method === 'email' ? 'Enlace enviado al correo.' : 'Enlace enviado por WhatsApp.', ...(returnDevelopmentLink ? { developmentLink: link } : {}) });
  } catch (error) { console.error(error); res.status(502).json({ message: error.message || 'No fue posible enviar el enlace.' }); }
});

app.post('/api/payments/checkout', authenticate, async (req, res) => {
  const items = req.body.items;
  if (!Array.isArray(items) || !items.length) return res.status(422).json({ message: 'Agrega al menos una joya al carrito.' });
  const connection = await pool.getConnection();
  try {
    const stripe = getStripe(); await connection.beginTransaction(); let total = 0; const prepared = [];
    for (const item of items) {
      const [rows] = await connection.query('SELECT id,name,price,stock,image_url FROM products WHERE id=? AND active=1', [item.productId]);
      const product = rows[0]; const quantity = Number(item.quantity);
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stock) throw new Error(`Stock no disponible para ${product?.name || 'un producto'}.`);
      total += Number(product.price) * quantity; prepared.push({ product, quantity });
    }
    const [order] = await connection.query("INSERT INTO orders(user_id,total,status,payment_status) VALUES(?,?,'PENDING','PENDING')", [req.user.id, total]);
    for (const { product, quantity } of prepared) await connection.query('INSERT INTO order_items(order_id,product_id,quantity,unit_price) VALUES(?,?,?,?)', [order.insertId, product.id, quantity, product.price]);
    const url = new URL(process.env.FRONTEND_URL || 'http://localhost:4200');
    const session = await stripe.checkout.sessions.create({ mode: 'payment', customer_email: req.user.email, line_items: prepared.map(({ product, quantity }) => ({ quantity, price_data: { currency: 'mxn', unit_amount: Math.round(Number(product.price) * 100), product_data: { name: product.name, images: product.image_url ? [product.image_url] : [] } } })), metadata: { orderId: String(order.insertId), userId: String(req.user.id) }, success_url: `${url.origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${url.origin}/?payment=cancel` });
    await connection.query('UPDATE orders SET payment_session_id=? WHERE id=?', [session.id, order.insertId]);
    await connection.commit(); res.status(201).json({ url: session.url });
  } catch (error) { await connection.rollback(); res.status(422).json({ message: error.message || 'No fue posible crear el pago.' }); }
  finally { connection.release(); }
});
app.get('/api/payments/verify/:sessionId', authenticate, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const stripe = getStripe(); const [orders] = await connection.query('SELECT * FROM orders WHERE payment_session_id=? AND user_id=?', [req.params.sessionId, req.user.id]); const order = orders[0];
    if (!order) return res.status(404).json({ message: 'Pago no encontrado para esta cuenta.' });
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
    if (session.payment_status !== 'paid') return res.status(422).json({ message: 'Stripe aún no confirma el pago.' });
    if (order.status === 'CONFIRMED') return res.json({ message: 'Pago ya confirmado.', total: order.total });
    await connection.beginTransaction(); const [lines] = await connection.query('SELECT oi.quantity,p.id,p.name,p.stock FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? FOR UPDATE', [order.id]);
    for (const line of lines) { if (line.stock < line.quantity) throw new Error(`La pieza ${line.name} ya no tiene existencias suficientes.`); await connection.query('UPDATE products SET stock=stock-? WHERE id=?', [line.quantity, line.id]); }
    await connection.query("UPDATE orders SET status='CONFIRMED',payment_status='PAID' WHERE id=?", [order.id]); await connection.commit();
    res.json({ message: 'Pago confirmado. Tu compra quedó registrada.', total: order.total });
  } catch (error) { await connection.rollback(); res.status(422).json({ message: error.message || 'No se pudo confirmar el pago.' }); }
  finally { connection.release(); }
});
app.post('/api/auth/reset-password', async (req, res) => {
  const { email = '', token = '', password = '' } = req.body;
  if (!validPassword(password)) return res.status(422).json({ message: 'La contraseña necesita al menos 8 caracteres, una letra y un número.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const [rows] = await pool.query(`SELECT u.id FROM password_reset_tokens pr JOIN users u ON u.id=pr.user_id WHERE u.email=? AND pr.token_hash=? AND pr.expires_at > NOW()`, [email.toLowerCase(), tokenHash]);
  if (!rows[0]) return res.status(422).json({ message: 'El enlace de recuperación es inválido o venció.' });
  await pool.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(password, 12), rows[0].id]);
  await pool.query('DELETE FROM password_reset_tokens WHERE user_id=?', [rows[0].id]);
  res.json({ message: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
});

app.post('/api/orders', authenticate, async (req, res) => {
  const items = req.body.items;
  if (!Array.isArray(items) || !items.length) return res.status(422).json({ message: 'Agrega al menos una joya al carrito.' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction(); let total = 0; const prepared = [];
    for (const item of items) {
      const [rows] = await connection.query('SELECT id,name,price,stock FROM products WHERE id=? AND active=1 FOR UPDATE', [item.productId]);
      const product = rows[0]; const quantity = Number(item.quantity);
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stock) throw new Error(`Stock no disponible para ${product?.name || 'un producto'}.`);
      total += Number(product.price) * quantity; prepared.push({ product, quantity });
    }
    const [order] = await connection.query('INSERT INTO orders(user_id,total,status) VALUES(?, ?, "CONFIRMED")', [req.user.id, total]);
    for (const { product, quantity } of prepared) {
      await connection.query('INSERT INTO order_items(order_id,product_id,quantity,unit_price) VALUES(?,?,?,?)', [order.insertId, product.id, quantity, product.price]);
      await connection.query('UPDATE products SET stock=stock-? WHERE id=?', [quantity, product.id]);
    }
    await connection.commit(); res.status(201).json({ message: 'Compra confirmada. Gracias por elegir Brillo ITO.', orderId: order.insertId, total });
  } catch (error) { await connection.rollback(); res.status(422).json({ message: error.message || 'No fue posible registrar la compra.' }); }
  finally { connection.release(); }
});

app.get('/api/admin/dashboard', authenticate, adminOnly, async (_, res) => {
  const [[inventory]] = await pool.query('SELECT COUNT(*) products, COALESCE(SUM(stock),0) units, COALESCE(SUM(CASE WHEN stock <= 3 THEN 1 ELSE 0 END),0) lowStock FROM products WHERE active=1');
  const [[sales]] = await pool.query("SELECT COUNT(*) orders, COALESCE(SUM(total),0) revenue FROM orders WHERE status='CONFIRMED'");
  const [recentOrders] = await pool.query('SELECT o.id,o.total,o.created_at AS createdAt,u.name AS customer FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC LIMIT 8');
  res.json({ inventory, sales, recentOrders });
});
app.get('/api/admin/products', authenticate, adminOnly, async (_, res) => { const [rows] = await pool.query('SELECT p.id,p.name,p.description,p.price,p.stock,p.image_url AS imageUrl,p.category_id AS categoryId,p.active,c.name AS category FROM products p JOIN categories c ON c.id=p.category_id ORDER BY p.created_at DESC'); res.json(rows); });
app.get('/api/admin/users', authenticate, adminOnly, async (_, res) => {
  const [rows] = await pool.query('SELECT id,name,email,phone,role,created_at AS createdAt FROM users ORDER BY created_at DESC');
  res.json(rows);
});
app.delete('/api/admin/users/:id', authenticate, adminOnly, async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId)) return res.status(422).json({ message: 'Usuario inválido.' });
  if (userId === req.user.id) return res.status(422).json({ message: 'No puedes eliminar tu propia cuenta.' });
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query('SELECT id,role FROM users WHERE id=?', [userId]);
    const user = rows[0];
    if (!user) return res.status(404).json({ message: 'Usuario no encontrado.' });
    if (user.role === 'ADMIN') return res.status(422).json({ message: 'No se pueden eliminar cuentas administradoras.' });
    await connection.beginTransaction();
    await connection.query('DELETE oi FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.user_id=?', [userId]);
    await connection.query('DELETE FROM orders WHERE user_id=?', [userId]);
    await connection.query('DELETE FROM users WHERE id=?', [userId]);
    await connection.commit();
    res.json({ message: 'Usuario eliminado.' });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ message: 'No fue posible eliminar el usuario.' });
  } finally { connection.release(); }
});
app.post('/api/admin/products', authenticate, adminOnly, async (req, res) => {
  const errors = productErrors(req.body); if (Object.keys(errors).length) return res.status(422).json({ message: 'Revisa el formulario.', errors });
  const { name, description = '', price, stock, categoryId, imageUrl } = req.body;
  const [result] = await pool.query('INSERT INTO products(name,description,price,stock,category_id,image_url) VALUES(?,?,?,?,?,?)', [name.trim(), description.trim(), price, stock, categoryId, imageUrl.trim()]);
  res.status(201).json({ message: 'Producto agregado al inventario.', id: result.insertId });
});
app.put('/api/admin/products/:id', authenticate, adminOnly, async (req, res) => {
  const errors = productErrors(req.body); if (Object.keys(errors).length) return res.status(422).json({ message: 'Revisa el formulario.', errors });
  const { name, description = '', price, stock, categoryId, imageUrl } = req.body;
  const [result] = await pool.query('UPDATE products SET name=?,description=?,price=?,stock=?,category_id=?,image_url=? WHERE id=?', [name.trim(), description.trim(), price, stock, categoryId, imageUrl.trim(), req.params.id]);
  result.affectedRows ? res.json({ message: 'Producto actualizado.' }) : res.status(404).json({ message: 'Producto no encontrado.' });
});
app.delete('/api/admin/products/:id', authenticate, adminOnly, async (req, res) => { const [result] = await pool.query('UPDATE products SET active=0 WHERE id=?', [req.params.id]); result.affectedRows ? res.json({ message: 'Producto eliminado del catálogo.' }) : res.status(404).json({ message: 'Producto no encontrado.' }); });

app.use((error, _, res, __) => { console.error(error); res.status(500).json({ message: 'Ocurrió un error interno.' }); });
app.listen(Number(process.env.PORT || 3000), () => {
  console.log(`API disponible en http://localhost:${process.env.PORT || 3000}`);
  void prepareDatabase();
  setInterval(() => void prepareDatabase(), 30000);
});
