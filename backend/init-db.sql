-- PostgreSQL initialization script
-- This runs automatically when the PostgreSQL container starts for the first time

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- The tables will be created by the FastAPI application on startup
-- This script just ensures the database exists and has proper encoding

-- Set timezone
SET timezone = 'UTC';

-- Grant permissions (if using a non-superuser)
-- GRANT ALL PRIVILEGES ON DATABASE shop_manager TO shop_user;
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO shop_user;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO shop_user;
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO shop_user;
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO shop_user;