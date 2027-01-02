-- İlk sürümün şemasından, yeni tablolarla adı çakışan bir kesit.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TABLE cafes (id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), name TEXT, initial_password TEXT, updated_at TIMESTAMPTZ);
CREATE TABLE profiles (id UUID PRIMARY KEY, email TEXT, cafe_id UUID REFERENCES cafes(id));
CREATE TABLE tables (id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), cafe_id UUID REFERENCES cafes(id), table_number INT);
CREATE TABLE orders (id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), cafe_id UUID REFERENCES cafes(id), table_id UUID REFERENCES tables(id), customer_name TEXT);
CREATE TABLE service_calls (id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), cafe_id UUID REFERENCES cafes(id));
CREATE INDEX idx_orders_table_id ON orders(table_id);
CREATE TRIGGER update_cafes_updated_at BEFORE UPDATE ON cafes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
ALTER TABLE service_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY calls ON service_calls USING (cafe_id IN (SELECT cafe_id FROM profiles WHERE id = auth.uid()));
CREATE FUNCTION handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE FUNCTION create_cafe_and_link_profile(p_name TEXT) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$ INSERT INTO cafes (name) VALUES (p_name) $$;
ALTER PUBLICATION supabase_realtime ADD TABLE orders, service_calls;
INSERT INTO cafes (name, initial_password) VALUES ('Eski kafe', 'deneme');
