-- name: preorder
-- what: товари в передзамовленні (getpreorderproductcodes), видимі
-- use: кнопка «Передзамовити», форма передзамовлення, чекаут передзамовлення (звичайний шаблон)
-- note: на проді — лише підказка: кнопку звіряти на ПДП, форму там не відправляти (реальна заявка)
select pc.goodcode code, pc.goodtitle title, pc.ispreorder
from getpreorderproductcodes() p
join productcommonrelations pc on pc.goodcode = p.code and pc.goodvisible
order by random() limit :limit;
