-- name: kit-combined
-- what: комбіновані товари-комплекти (combinedproductkits): код комплекту і його частини
-- use: комбінований товар у кошику й на чекауті, залишки комплекту vs частин, частина в передзамовленні
select k.kitcode code, pc.goodtitle title, k.kitproductscode parts,
       exists (select 1 from rests r where r.code = k.kitcode and r.cityid = 11 and r.rest > 0) in_stock
from combinedproductkits k
join productcommonrelations pc on pc.goodcode = k.kitcode and pc.goodvisible
order by random() limit :limit;
