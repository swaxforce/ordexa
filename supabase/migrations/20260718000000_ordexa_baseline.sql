-- Ordexa Clean Baseline Migration
-- Version: 1.0.0
-- Description: Sets up the unified multi-tenant schema (Platform -> Organization -> Branch -> Table)

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. ORGANIZATIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ============================================
-- 2. BRANCHES TABLE (Cafe Branches)
-- ============================================
CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(255),
    logo_url TEXT,
    cover_image_url TEXT,
    currency VARCHAR(3) DEFAULT 'TRY',
    tax_rate DECIMAL(5, 2) DEFAULT 18.00,
    show_tax BOOLEAN DEFAULT true,
    is_active BOOLEAN DEFAULT true,
    is_paid BOOLEAN DEFAULT true,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_branches_slug ON branches(slug);
CREATE INDEX IF NOT EXISTS idx_branches_organization_id ON branches(organization_id);

-- ============================================
-- 3. PROFILES TABLE (Linked to auth.users)
-- ============================================
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    avatar_url TEXT,
    role VARCHAR(50) DEFAULT 'staff', -- 'super_admin', 'admin', 'manager', 'staff'
    is_active BOOLEAN DEFAULT true,
    is_platform_admin BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);

-- ============================================
-- 4. ORGANIZATION MEMBERSHIPS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS organization_memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'admin', -- 'owner', 'admin'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(organization_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_org_memberships_profile ON organization_memberships(profile_id);

-- ============================================
-- 5. BRANCH MEMBERSHIPS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS branch_memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'staff', -- 'manager', 'staff'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(branch_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_branch_memberships_profile ON branch_memberships(profile_id);

-- ============================================
-- 6. TABLES TABLE (Restaurant Tables)
-- ============================================
CREATE TABLE IF NOT EXISTS tables (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    table_number VARCHAR(50) NOT NULL,
    name VARCHAR(255),
    capacity INTEGER DEFAULT 4,
    is_active BOOLEAN DEFAULT true,
    location VARCHAR(255), -- 'indoor', 'outdoor', 'terrace', etc.
    public_token UUID NOT NULL DEFAULT uuid_generate_v4() UNIQUE,
    qr_token VARCHAR(50) UNIQUE, -- Token-based QR code access
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    archived_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(branch_id, table_number)
);

CREATE INDEX IF NOT EXISTS idx_tables_branch_id ON tables(branch_id);
CREATE INDEX IF NOT EXISTS idx_tables_public_token ON tables(public_token);
CREATE INDEX IF NOT EXISTS idx_tables_is_active ON tables(is_active);

-- ============================================
-- 7. CATEGORIES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_branch_id ON categories(branch_id);

-- ============================================
-- 8. PRODUCTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    image_url TEXT,
    is_available BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    preparation_time INTEGER,
    sort_order INTEGER DEFAULT 0,
    options JSONB DEFAULT '[]',
    icon VARCHAR(50) DEFAULT '🍽️',
    stock INTEGER DEFAULT 0,
    department VARCHAR(100) DEFAULT 'kitchen', -- 'kitchen', 'bar', etc.
    stock_quantity INTEGER DEFAULT 0,
    min_stock_threshold INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_branch_id ON products(branch_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_is_available ON products(is_available);

-- ============================================
-- 9. ORDERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    order_number VARCHAR(100) NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) NOT NULL,
    discount_amount DECIMAL(10, 2) DEFAULT 0.00,
    final_amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' NOT NULL, -- 'pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'
    payment_status VARCHAR(50) DEFAULT 'unpaid' NOT NULL, -- 'unpaid', 'paid'
    payment_method VARCHAR(50), -- 'cash', 'card'
    table_id UUID REFERENCES tables(id) ON DELETE SET NULL,
    customer_name VARCHAR(255),
    customer_phone VARCHAR(50),
    special_requests TEXT,
    is_takeaway BOOLEAN DEFAULT false,
    deleted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_branch_id ON orders(branch_id);
CREATE INDEX IF NOT EXISTS idx_orders_table_id ON orders(table_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- ============================================
-- 10. ORDER ITEMS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    options JSONB DEFAULT '{}',
    special_instructions TEXT,
    status VARCHAR(50) DEFAULT 'pending' NOT NULL, -- 'pending', 'preparing', 'ready', 'delivered', 'cancelled'
    product_department VARCHAR(100) DEFAULT 'kitchen',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_branch_id ON order_items(branch_id);

-- ============================================
-- 11. ORDER HISTORY TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS order_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    order_id UUID NOT NULL,
    table_id UUID,
    status VARCHAR(50) NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(50),
    payment_status VARCHAR(50),
    completed_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_history_branch ON order_history(branch_id);

-- ============================================
-- 12. MONTHLY REVENUE TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS monthly_revenue (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    total_revenue DECIMAL(10, 2) DEFAULT 0.00 NOT NULL,
    total_orders INTEGER DEFAULT 0 NOT NULL,
    average_order_value DECIMAL(10, 2) DEFAULT 0.00 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(branch_id, year, month)
);

-- ============================================
-- 13. SERVICE CALLS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS service_calls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    table_id UUID REFERENCES tables(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'waiter', 'bill_cash', 'bill_card'
    status VARCHAR(50) DEFAULT 'pending' NOT NULL, -- 'pending', 'active', 'completed', 'cancelled'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_service_calls_branch ON service_calls(branch_id);

-- ============================================
-- 14. CAMPAIGNS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    discount_percentage DECIMAL(5, 2),
    image_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ============================================
-- 15. COUPONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS coupons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    discount_amount DECIMAL(10, 2) NOT NULL,
    min_order_amount DECIMAL(10, 2) DEFAULT 0.00,
    max_usages INTEGER DEFAULT 100,
    usages_count INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    expiry_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(branch_id, code)
);

-- ============================================
-- 16. REVIEWS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
    comment TEXT,
    customer_name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ============================================
-- 17. NOTIFICATIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'order', 'service_call', etc.
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ============================================
-- 18. STATIONS TABLE (Kitchen, Bar, etc.)
-- ============================================
CREATE TABLE IF NOT EXISTS stations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'kitchen', 'bar', 'cashier'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stations_branch_id ON stations(branch_id);

-- ============================================
-- 19. PAYMENTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    amount DECIMAL(10, 2) NOT NULL,
    method VARCHAR(50) NOT NULL, -- 'cash', 'card', 'transfer'
    status VARCHAR(50) DEFAULT 'completed' NOT NULL, -- 'pending', 'completed', 'failed', 'refunded'
    transaction_id VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_branch_id ON payments(branch_id);

-- ============================================
-- 20. STOCK ITEMS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS stock_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    unit VARCHAR(50) NOT NULL, -- 'kg', 'litre', 'piece', etc.
    current_quantity DECIMAL(10, 2) DEFAULT 0,
    min_quantity DECIMAL(10, 2) DEFAULT 0,
    max_quantity DECIMAL(10, 2),
    cost_per_unit DECIMAL(10, 2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stock_items_branch_id ON stock_items(branch_id);

-- ============================================
-- 21. STOCK MOVEMENTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS stock_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    stock_item_id UUID NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
    movement_type VARCHAR(50) NOT NULL, -- 'in', 'out', 'adjustment'
    quantity DECIMAL(10, 2) NOT NULL,
    reason VARCHAR(255),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_stock_item_id ON stock_movements(stock_item_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_branch_id ON stock_movements(branch_id);

-- ============================================
-- 22. PLATFORM AUDIT LOGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS platform_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    action VARCHAR(255) NOT NULL,
    target_type VARCHAR(100), -- 'organization', 'branch', 'user', etc.
    target_id UUID,
    details JSONB DEFAULT '{}',
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON platform_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON platform_audit_logs(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON platform_audit_logs(created_at);

-- ============================================
-- AUTOMATIC TIMESTAMPS FUNCTION & TRIGGERS
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = TIMEZONE('utc'::text, NOW());
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_branches_updated_at BEFORE UPDATE ON branches FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_tables_updated_at BEFORE UPDATE ON tables FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_categories_updated_at BEFORE UPDATE ON categories FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_order_items_updated_at BEFORE UPDATE ON order_items FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_monthly_revenue_updated_at BEFORE UPDATE ON monthly_revenue FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_service_calls_updated_at BEFORE UPDATE ON service_calls FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_campaigns_updated_at BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_coupons_updated_at BEFORE UPDATE ON coupons FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_stations_updated_at BEFORE UPDATE ON stations FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_stock_items_updated_at BEFORE UPDATE ON stock_items FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- ============================================
-- AUTH PROFILE INTEGRATION
-- ============================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', 'Yeni Kullanıcı'),
    'staff',
    true
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on all public tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_revenue ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. Profiles Policies
CREATE POLICY "Profiles are viewable by authenticated users" ON profiles
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile" ON profiles
    FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- 2. Organizations Policies
CREATE POLICY "Users can view organizations they belong to" ON organizations
    FOR SELECT TO authenticated USING (
        id IN (SELECT organization_id FROM organization_memberships WHERE profile_id = auth.uid())
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

CREATE POLICY "Platform admins can manage organizations" ON organizations
    FOR ALL TO authenticated USING (
        (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 3. Branches Policies
CREATE POLICY "Active branches are viewable by everyone" ON branches
    FOR SELECT USING (is_active = true);

CREATE POLICY "Branch management policy" ON branches
    FOR ALL TO authenticated USING (
        organization_id IN (SELECT organization_id FROM organization_memberships WHERE profile_id = auth.uid() AND role = 'owner')
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 4. Tables Policies
CREATE POLICY "Active tables are viewable by everyone" ON tables
    FOR SELECT USING (is_active = true);

CREATE POLICY "Table management policy" ON tables
    FOR ALL TO authenticated USING (
        branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid() AND role = 'manager')
        OR branch_id IN (
            SELECT b.id FROM branches b 
            JOIN organization_memberships om ON om.organization_id = b.organization_id 
            WHERE om.profile_id = auth.uid() AND om.role = 'owner'
        )
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 5. Categories Policies
CREATE POLICY "Categories are viewable by everyone" ON categories
    FOR SELECT USING (true);

CREATE POLICY "Category management policy" ON categories
    FOR ALL TO authenticated USING (
        branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 6. Products Policies
CREATE POLICY "Available products are viewable by everyone" ON products
    FOR SELECT USING (is_available = true);

CREATE POLICY "Product management policy" ON products
    FOR ALL TO authenticated USING (
        branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 7. Orders & Order Items Policies
CREATE POLICY "Orders are insertable by everyone" ON orders
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Order items are insertable by everyone" ON order_items
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Orders are viewable by everyone" ON orders
    FOR SELECT USING (true);

CREATE POLICY "Order items are viewable by everyone" ON order_items
    FOR SELECT USING (true);

CREATE POLICY "Orders management policy" ON orders
    FOR UPDATE TO authenticated USING (
        branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 8. Service Calls Policies
CREATE POLICY "Service calls can be created by everyone" ON service_calls
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Service calls are viewable by everyone" ON service_calls
    FOR SELECT USING (true);

CREATE POLICY "Service calls management policy" ON service_calls
    FOR ALL TO authenticated USING (
        branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
        OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
    );

-- 9. Campaigns & Coupons & Reviews Policies
CREATE POLICY "Campaigns are viewable by everyone" ON campaigns FOR SELECT USING (is_active = true);
CREATE POLICY "Coupons are viewable by everyone" ON coupons FOR SELECT USING (is_active = true);
CREATE POLICY "Reviews can be created by everyone" ON reviews FOR INSERT WITH CHECK (true);
CREATE POLICY "Reviews are viewable by everyone" ON reviews FOR SELECT USING (true);

CREATE POLICY "Campaign management" ON campaigns FOR ALL TO authenticated USING (branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid()));
CREATE POLICY "Coupon management" ON coupons FOR ALL TO authenticated USING (branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid()));

-- 10. Stations Policies
CREATE POLICY "Stations are viewable by branch members" ON stations FOR SELECT USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Station management" ON stations FOR ALL TO authenticated USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

-- 11. Payments Policies
CREATE POLICY "Payments are viewable by branch members" ON payments FOR SELECT USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Payment management" ON payments FOR ALL TO authenticated USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

-- 12. Stock Policies
CREATE POLICY "Stock items are viewable by branch members" ON stock_items FOR SELECT USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Stock management" ON stock_items FOR ALL TO authenticated USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Stock movements are viewable by branch members" ON stock_movements FOR SELECT USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Stock movement management" ON stock_movements FOR ALL TO authenticated USING (
    branch_id IN (SELECT branch_id FROM branch_memberships WHERE profile_id = auth.uid())
    OR (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

-- 13. Platform Audit Logs Policies
CREATE POLICY "Audit logs are viewable by platform admins" ON platform_audit_logs FOR SELECT USING (
    (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

CREATE POLICY "Audit logs can be created by platform admins" ON platform_audit_logs FOR INSERT WITH CHECK (
    (SELECT is_platform_admin FROM profiles WHERE id = auth.uid()) = true
);

-- ============================================
-- RPC FUNCTIONS
-- ============================================

-- Create Order with Validation
CREATE OR REPLACE FUNCTION create_order_with_validation(
    p_table_token UUID,
    p_items JSONB,
    p_customer_name VARCHAR(255) DEFAULT NULL,
    p_customer_phone VARCHAR(50) DEFAULT NULL,
    p_special_requests TEXT DEFAULT NULL,
    p_is_takeaway BOOLEAN DEFAULT false
)
RETURNS JSONB AS $$
DECLARE
    v_table RECORD;
    v_branch RECORD;
    v_order_id UUID;
    v_order_number VARCHAR(100);
    v_total_amount DECIMAL(10, 2);
    v_tax_amount DECIMAL(10, 2);
    v_final_amount DECIMAL(10, 2);
    v_order_count INTEGER;
BEGIN
    -- Validate table token and get table info
    SELECT t.* INTO v_table
    FROM tables t
    JOIN branches b ON b.id = t.branch_id
    WHERE t.public_token = p_table_token AND t.is_active = true AND b.is_active = true;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'Invalid or inactive table token');
    END IF;
    
    -- Get branch info
    SELECT * INTO v_branch FROM branches WHERE id = v_table.branch_id;
    
    -- Calculate order number
    SELECT COUNT(*) INTO v_order_count FROM orders WHERE branch_id = v_branch.id;
    v_order_number := 'ORD-' || SUBSTRING(v_branch.id::TEXT, 1, 8) || LPAD((v_order_count + 1)::TEXT, 4, '0');
    
    -- Calculate amounts from database prices
    SELECT COALESCE(SUM((item->>'quantity')::DECIMAL * p.price), 0) INTO v_total_amount
    FROM jsonb_array_elements(p_items) item
    JOIN products p ON p.id = (item->>'product_id')::UUID
    WHERE p.branch_id = v_branch.id AND p.is_available = true;
    
    IF v_total_amount = 0 THEN
        RETURN jsonb_build_object('error', 'No valid products or prices');
    END IF;
    
    v_tax_amount := v_total_amount * (v_branch.tax_rate / 100);
    v_final_amount := v_total_amount + v_tax_amount;
    
    -- Create order
    INSERT INTO orders (
        branch_id, order_number, total_amount, tax_amount, final_amount,
        table_id, customer_name, customer_phone, special_requests, is_takeaway
    ) VALUES (
        v_branch.id, v_order_number, v_total_amount, v_tax_amount, v_final_amount,
        v_table.id, p_customer_name, p_customer_phone, p_special_requests, p_is_takeaway
    ) RETURNING id INTO v_order_id;
    
    -- Create order items
    INSERT INTO order_items (branch_id, order_id, product_id, quantity, unit_price, total_price)
    SELECT 
        v_branch.id,
        v_order_id,
        (item->>'product_id')::UUID,
        (item->>'quantity')::INTEGER,
        p.price,
        (item->>'quantity')::DECIMAL * p.price
    FROM jsonb_array_elements(p_items) item
    JOIN products p ON p.id = (item->>'product_id')::UUID
    WHERE p.branch_id = v_branch.id AND p.is_available = true;
    
    RETURN jsonb_build_object(
        'success', true,
        'order_id', v_order_id,
        'order_number', v_order_number,
        'total_amount', v_final_amount
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Clean Database Completely (Platform Admin Only)
CREATE OR REPLACE FUNCTION clean_database_completely()
RETURNS JSONB AS $$
BEGIN
    -- Check if caller is platform admin
    IF NOT EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND is_platform_admin = true
    ) THEN
        RAISE EXCEPTION 'Only platform admins can clean the database';
    END IF;
    
    -- Delete in correct order respecting foreign keys
    DELETE FROM stock_movements;
    DELETE FROM stock_items;
    DELETE FROM payments;
    DELETE FROM order_items;
    DELETE FROM order_history;
    DELETE FROM orders;
    DELETE FROM service_calls;
    DELETE FROM coupons;
    DELETE FROM campaigns;
    DELETE FROM reviews;
    DELETE FROM notifications;
    DELETE FROM products;
    DELETE FROM categories;
    DELETE FROM stations;
    DELETE FROM tables;
    DELETE FROM branch_memberships;
    DELETE FROM organization_memberships;
    DELETE FROM branches;
    DELETE FROM organizations;
    
    RETURN jsonb_build_object('success', true, 'message', 'Database cleaned completely');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create Organization with Branch
CREATE OR REPLACE FUNCTION create_organization_with_branch(
    p_organization_name VARCHAR(255),
    p_branch_name VARCHAR(255),
    p_branch_slug VARCHAR(255),
    p_owner_email VARCHAR(255),
    p_owner_full_name VARCHAR(255),
    p_table_count INTEGER DEFAULT 10
)
RETURNS JSONB AS $$
DECLARE
    v_org_id UUID;
    v_branch_id UUID;
    v_profile_id UUID;
    v_table_id UUID;
    v_counter INTEGER;
BEGIN
    -- Check if caller is platform admin
    IF NOT EXISTS (
        SELECT 1 FROM profiles 
        WHERE id = auth.uid() AND is_platform_admin = true
    ) THEN
        RAISE EXCEPTION 'Only platform admins can create organizations';
    END IF;
    
    -- Create organization
    INSERT INTO organizations (name) VALUES (p_organization_name) RETURNING id INTO v_org_id;
    
    -- Create branch
    INSERT INTO branches (organization_id, name, slug) VALUES (v_org_id, p_branch_name, p_branch_slug) RETURNING id INTO v_branch_id;
    
    -- Create or get owner profile
    SELECT id INTO v_profile_id FROM profiles WHERE email = p_owner_email;
    
    IF v_profile_id IS NULL THEN
        -- Profile will be created by auth trigger, just update it
        -- This assumes auth user already exists
        UPDATE profiles SET full_name = p_owner_full_name, role = 'admin' WHERE email = p_owner_email RETURNING id INTO v_profile_id;
    END IF;
    
    -- Create organization membership
    INSERT INTO organization_memberships (organization_id, profile_id, role) VALUES (v_org_id, v_profile_id, 'owner');
    
    -- Create branch membership
    INSERT INTO branch_memberships (branch_id, profile_id, role) VALUES (v_branch_id, v_profile_id, 'manager');
    
    -- Create tables
    FOR v_counter IN 1..p_table_count LOOP
        INSERT INTO tables (branch_id, table_number, name) VALUES (v_branch_id, v_counter::TEXT, 'Masa ' || v_counter::TEXT);
    END LOOP;
    
    -- Log audit
    INSERT INTO platform_audit_logs (actor_id, actor_email, action, target_type, target_id, details)
    VALUES (auth.uid(), p_owner_email, 'create_organization_with_branch', 'organization', v_org_id, jsonb_build_object('branch_id', v_branch_id, 'table_count', p_table_count));
    
    RETURN jsonb_build_object(
        'success', true,
        'organization_id', v_org_id,
        'branch_id', v_branch_id,
        'profile_id', v_profile_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- END OF MIGRATION
-- ============================================
