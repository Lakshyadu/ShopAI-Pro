with open('d:/ai-shop-manager-updated/backend/main.py', 'r') as f:
    content = f.read()
print(f"Current length: {len(content)}")
print(f"Has sqlalchemy: {'sqlalchemy' in content}")
print(f"Has async: {'async def' in content}")