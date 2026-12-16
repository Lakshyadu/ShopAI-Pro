#!/usr/bin/env python3
"""Build script to generate main.py with PostgreSQL/SQLite support."""

def main():
    # Read the template file
    with open('d:/ai-shop-manager-updated/backend/main.py.template', 'r') as f:
        template = f.read()
    
    # Write to main.py
    with open('d:/ai-shop-manager-updated/backend/main.py', 'w', encoding='utf-8') as f:
        f.write(template)
    
    print("main.py generated successfully!")

if __name__ == "__main__":
    main()