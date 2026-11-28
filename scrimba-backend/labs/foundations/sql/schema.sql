-- Run only in a fresh, disposable PostgreSQL database.
BEGIN;
CREATE TABLE categories(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,name text NOT NULL UNIQUE);
CREATE TABLE products(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id bigint NOT NULL REFERENCES categories(id),name text NOT NULL,
  price_cents integer NOT NULL CHECK(price_cents>=0),stock integer NOT NULL CHECK(stock>=0));
CREATE TABLE reservations(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products(id),request_id text NOT NULL UNIQUE,
  quantity integer NOT NULL CHECK(quantity>0),price_cents integer NOT NULL CHECK(price_cents>=0));
INSERT INTO categories(name) VALUES ('stationery'),('home'),('empty');
INSERT INTO products(category_id,name,price_cents,stock) VALUES
 (1,'Notebook',500,20),(1,'Pen',150,50),(2,'Mug',1200,10),(2,'Lamp',3500,4);
CREATE INDEX products_category_price_idx ON products(category_id,price_cents);
COMMIT;
