-- name: out-of-stock
-- what: видимий товар без залишку ніде (немає рядка в rests з rest > 0) і не передзамовлення
-- use: «Немає в наявності», «Повідомити про наявність», товар, що зникає з кошика на чекауті
select pc.goodcode code, pc.goodtitle title, c.uniquename class
from productcommonrelations pc
join classes c on c.classid = pc.classid
where pc.goodvisible and not coalesce(pc.ispreorder, false)
  and not exists (select 1 from rests r where r.code = pc.goodcode and r.rest > 0)
  and not exists (select 1 from getpreorderproductcodes() p where p.code = pc.goodcode)
order by random() limit :limit;
