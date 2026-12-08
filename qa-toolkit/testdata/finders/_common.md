Спільне для всіх пошуковиків (не SQL, тому `find.py` його не запускає):
- «у наявності» = `rests.cityid = 11 and rest > 0` (11 — Київ, `RestsJobSettings:CityId`);
- «видимий» = `productcommonrelations.goodvisible`;
- акція активна = `visible and (datefrom is null or datefrom <= now()) and (dateto is null or dateto > now())`;
- пакети: 7 — подарунок, 10 — «Разом дешевше», 23 — комплекти «пральна + сушильна», 4/5 — масові знижки;
  `packages.title` = `<specialofferid>_<externalid>_<кодГоловного>_<кодДоданого>`.
