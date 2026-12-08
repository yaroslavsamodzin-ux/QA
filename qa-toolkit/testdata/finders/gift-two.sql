-- name: gift-two
-- what: товар з двома подарунками (дві різні подарункові акції, пакети 7)
-- use: кілька подарунків в одному товарі; які падають у кошик
-- Подарунок = packages.packagetypeid=7
-- (title: <specialofferid>_<external>_<кодГоловного>_<кодПодарунка>), акція активна і видима.
-- В одному пакеті type 7 завжди рівно один подарунок, тож «два подарунки» = дві різні акції.
-- Кілька пакетів однієї акції — це варіанти вибору (напр. колір), а не додатковий подарунок.
with g as (
 select p.mainobjectclassid c, p.mainobjectid i, s.id offer, o.minorobjectclassid mc, o.minorobjectid mi
 from packages p
 join packagesobjects o on o.packageid = p.id
 join specialoffers s on s.id = split_part(p.title, '_', 1)::int
 where p.packagetypeid = 7 and s.visible
   and (s.dateto is null or s.dateto > now()) and (s.datefrom is null or s.datefrom <= now()))
select pc.goodcode code, pc.goodtitle title, c.uniquename class,
 string_agg(distinct g.offer || ' «' || coalesce(s_.title, '') || '»', ' | ') offers,
 string_agg(distinct oc.goodcode || ' ' || oc.goodtitle, ' | ') gifts
from g
join productcommonrelations pc on pc.classid = g.c and pc.goodid = g.i and pc.goodvisible
join classes c on c.classid = g.c
join productcommonrelations oc on oc.classid = g.mc and oc.goodid = g.mi
left join specialoffers_ s_ on s_.id = g.offer and s_.languageid = 1
group by 1, 2, 3
having count(distinct g.offer) = 2 and count(distinct (g.mc, g.mi)) = 2
order by class, pc.goodcode
limit :limit;
