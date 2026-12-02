CREATE DATABASE IF NOT EXISTS joyeria_ito CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE joyeria_ito;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(160) NOT NULL UNIQUE, phone CHAR(10) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL, role ENUM('ADMIN','CLIENT') NOT NULL DEFAULT 'CLIENT', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE categories (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(60) NOT NULL UNIQUE);
CREATE TABLE products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(150) NOT NULL, description TEXT NOT NULL, price DECIMAL(10,2) NOT NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0, image_url VARCHAR(500) NOT NULL, category_id INT UNSIGNED NOT NULL, active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(category_id) REFERENCES categories(id)
);
CREATE TABLE orders (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, total DECIMAL(10,2) NOT NULL, status ENUM('CONFIRMED','CANCELLED') NOT NULL DEFAULT 'CONFIRMED', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id));
CREATE TABLE order_items (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, order_id INT UNSIGNED NOT NULL, product_id INT UNSIGNED NOT NULL, quantity INT UNSIGNED NOT NULL, unit_price DECIMAL(10,2) NOT NULL, FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(product_id) REFERENCES products(id));
CREATE TABLE password_reset_tokens (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, token_hash CHAR(64) NOT NULL, expires_at DATETIME NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);

INSERT INTO categories(name) VALUES ('Cadenas'),('Pulseras'),('Anillos'),('Relojes'),('Aretes'),('Dijes');
-- Contraseña inicial de ambas cuentas: Admin123! y Cliente123!
INSERT INTO users(name,email,password_hash,role) VALUES
('Administradora Brillo ITO','admin@brilloito.com','$2y$10$xFXxsKoRgqR0Pu1okJpTj.M3BzntRWhMNxbjzZH3BfdNMaiIn6t6a','ADMIN'),
('Cliente de prueba','cliente@brilloito.com','$2y$10$Y/5cU.uJcN9EuHZOysaDu.QAFqNVDtzxWZ2ceIIZf8q5YN16VgzBK','CLIENT');
INSERT INTO products(name,description,price,stock,image_url,category_id) VALUES
('Cadena Aura Dorada','Cadena delicada con acabado dorado y dije circular.',1290.00,12,'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=900&q=85',1),
('Pulsera Nudo de Luz','Pulsera ajustable de plata con detalle trenzado.',890.00,8,'https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=900&q=85',2),
('Anillo Solitario','Anillo minimalista con piedra brillante.',1590.00,5,'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=900&q=85',3),
('Reloj Eclipse','Reloj metálico clásico para uso diario.',2490.00,4,'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=900&q=85',4),
('Aretes Perla','Aretes con perla y acabado pulido.',720.00,14,'https://images.unsplash.com/photo-1635767798638-3665e3aee84e?auto=format&fit=crop&w=900&q=85',5),
('Dije Estrella','Dije pequeño para cadena, inspirado en el cielo nocturno.',640.00,20,'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=900&q=85',6);
