import psycopg
try:
    conn = psycopg.connect("host=localhost port=5432 dbname=turfmate user=postgres password=prady2718")
    cur = conn.cursor()
    cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
    tables = [r[0] for r in cur.fetchall()]
    print("Tables in public schema:")
    for t in tables:
        print(f" - {t}")
    conn.close()
except Exception as e:
    print(f"Error: {e}")
