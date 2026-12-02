USE joyeria_ito;

ALTER TABLE orders MODIFY status ENUM('PENDING','CONFIRMED','CANCELLED') NOT NULL DEFAULT 'PENDING';
ALTER TABLE orders ADD COLUMN payment_session_id VARCHAR(255) NULL AFTER status;
CREATE UNIQUE INDEX orders_payment_session_id_unique ON orders (payment_session_id);
ALTER TABLE orders ADD COLUMN payment_status VARCHAR(30) NOT NULL DEFAULT 'PENDING' AFTER payment_session_id;

INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Cadena Horizonte','Cadena de eslabones finos con brillo dorado.',1180,15,'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Cadenas' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Cadena Horizonte');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Cadena Luna Plata','Cadena plateada con dije de luna minimalista.',980,11,'https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Cadenas' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Cadena Luna Plata');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Pulsera Esmeralda','Pulsera de delicados cristales verdes.',1350,7,'https://images.unsplash.com/photo-1573408301185-9146fe634ad0?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Pulseras' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Pulsera Esmeralda');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Pulsera Aura','Pulsera dorada de diseño moderno.',1100,18,'https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Pulseras' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Pulsera Aura');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Anillo Ónix','Anillo oscuro con piedra central de ónix.',1850,6,'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Anillos' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Anillo Ónix');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Anillo Infinito','Anillo de plata con símbolo de infinito.',960,9,'https://images.unsplash.com/photo-1543294001-f7cd5d7fb516?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Anillos' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Anillo Infinito');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Reloj Aurora','Reloj elegante con carátula clara.',3290,5,'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Relojes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Reloj Aurora');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Reloj Minimal','Reloj de acero con líneas limpias.',2190,10,'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Relojes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Reloj Minimal');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Aretes Aurora','Aretes largos con acabado luminoso.',840,12,'https://images.unsplash.com/photo-1635767798638-3665e3aee84e?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Aretes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Aretes Aurora');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Aretes Círculo','Aretes circulares clásicos en tono dorado.',760,16,'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Aretes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Aretes Círculo');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Dije Corazón','Dije delicado para acompañar una cadena.',620,19,'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Dijes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Dije Corazón');
INSERT INTO products(name,description,price,stock,image_url,category_id)
SELECT 'Dije Constelación','Dije con textura inspirada en las estrellas.',790,13,'https://images.unsplash.com/photo-1619119069152-a2b331eb392a?auto=format&fit=crop&w=900&q=85',id FROM categories WHERE name='Dijes' AND NOT EXISTS(SELECT 1 FROM products WHERE name='Dije Constelación');
