"""Каталог тестових даних: свіжі товари / акції / замовлення під кейс — з БД стенда, з посиланнями.

    python qa-toolkit/testdata/find.py list
    python qa-toolkit/testdata/find.py gift-one -t dev --stand samodzin
    python qa-toolkit/testdata/find.py in-stock -t dev --class noutbuki -n 3
    python qa-toolkit/testdata/find.py preorder -t stage --save qa-toolkit/tasks/CMS-28449/testdata/preorder.tsv

Запити — finders/*.sql, у шапці `-- name/what/use/note/url`. Параметри: :limit (-n), :'class' (--class).
Ходить через pg.py, тобто тільки читання (default_transaction_read_only). Вибірка випадкова (order by random()),
щоб не брати щоразу ті самі товари, які вже «зіпсовані» попередніми кейсами.
Посилання: -t dev → https://<stand>.foxtrot.cloud, stage → https://s.foxtrot.com.ua, prod-перевірка → --host.
Товар відкривається через /uk/search?query=<код> (редірект на ПДП), акція — /uk/actions/<id>.
"""
import argparse
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FINDERS = os.path.join(HERE, "finders")
PG = os.path.join(HERE, "..", "db", "pg.py")


def meta(path):
    m = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            r = re.match(r"--\s*(name|what|use|note|url):\s*(.*)", line)
            if r:
                m[r.group(1)] = (m.get(r.group(1), "") + " " + r.group(2)).strip()
            elif not line.startswith("--"):
                break
    m["file"] = path
    return m


def catalog():
    return {m["name"]: m for m in (meta(os.path.join(FINDERS, f)) for f in sorted(os.listdir(FINDERS)) if f.endswith(".sql")) if "name" in m}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("finder")
    p.add_argument("-t", "--target", choices=["dev", "stage", "dev01"], default="dev")
    p.add_argument("-n", "--limit", type=int, default=5)
    p.add_argument("--class", dest="cls", default="")
    p.add_argument("--stand", help="ім'я dyn-стенда для посилань (samodzin)")
    p.add_argument("--host", help="свій хост для посилань, напр. https://www.foxtrot.com.ua")
    p.add_argument("--save", help="зберегти TSV з посиланнями (у tasks/<KEY>/testdata/)")
    a = p.parse_args()

    cat = catalog()
    if a.finder == "list":
        for m in cat.values():
            print(f"{m['name']:<24} {m.get('what', '')}")
            if m.get("use"):
                print(f"{'':<24} кейси: {m['use']}")
        return
    if a.finder not in cat:
        sys.exit(f"Немає пошуковика «{a.finder}». Є: {', '.join(cat)}")
    m = cat[a.finder]
    if not re.fullmatch(r"[a-z0-9_]*", a.cls):
        sys.exit("--class — лише classes.uniquename (латиниця, цифри, _)")
    sql = open(m["file"], encoding="utf-8").read()
    sql = sql.replace(":limit", str(a.limit)).replace(":'class'", f"'{a.cls}'")

    env = dict(os.environ, PYTHONIOENCODING="utf-8")
    r = subprocess.run([sys.executable, PG, "-t", a.target], input=sql, capture_output=True, text=True, encoding="utf-8", env=env)
    if r.returncode:
        sys.exit(r.stderr.strip().splitlines()[-1] if r.stderr.strip() else f"pg.py exit {r.returncode}")
    lines = [l for l in r.stdout.splitlines() if l.strip()]
    if not lines:
        print("Нічого не знайдено — перевір, чи живі акції/залишки на цьому середовищі (-t).")
        return
    header, rows = lines[0].split("\t"), [l.split("\t") for l in lines[1:]]

    host = a.host or ({"dev": f"https://{a.stand}.foxtrot.cloud" if a.stand else None,
                       "stage": "https://s.foxtrot.com.ua"}.get(a.target))
    kind = m.get("url", "product")
    if host and kind != "none":
        header.append("url")
        for row in rows:
            code = row[0]
            row.append(f"{host}/uk/actions/{code}" if kind == "actions" else f"{host}/uk/search?query={code}")

    out = ["\t".join(header)] + ["\t".join(x) for x in rows]
    print(f"# {m['name']} · {a.target} · {len(rows)} шт · {m.get('what', '')}")
    if m.get("note"):
        print(f"# ! {m['note']}")
    print("\n".join(out))
    if a.save:
        os.makedirs(os.path.dirname(os.path.abspath(a.save)), exist_ok=True)
        with open(a.save, "w", encoding="utf-8") as f:
            f.write("\n".join(out) + "\n")
        print(f"→ {a.save}")


if __name__ == "__main__":
    main()
