-- name: action-tabs
-- what: активна акція з вкладками-категоріями (showtabs), категорії — у extradata
-- use: вкладки акції, фільтр на 0 товарів (раніше → 500 у _Tabs.cshtml); URL — /uk/actions/<offer>
-- url: actions
select s.id code, s_.title title, s.extradata, s.dateto
from specialoffers s
left join specialoffers_ s_ on s_.id = s.id and s_.languageid = 1
where s.visible and s.showtabs and (s.datefrom is null or s.datefrom <= now()) and (s.dateto is null or s.dateto > now())
order by random() limit :limit;
