import java.util.Arrays;

// Завдання до уроку 5. Логічні оператори
// Теорія: lessons/05-logic.html
public class Task05 {

    public static void main(String[] args) {

        // ===== Завдання 1. Атракціон =====
        // Пускають, якщо зріст від 120 І є квиток
        int height = 115;
        boolean hasTicket = true;

         boolean canRide = hasTicket && height >= 120;
        // виведи "Пускають? " + canRide
        //    мій здогад, що надрукується: false бо мають бути виконані обидві умови

        // пиши тут ↓
        System.out.println("Пускають? " + canRide);

        // ===== Завдання 2. Знижка =====
        // Знижка є, якщо студент АБО пенсіонер
        boolean isStudent = true;
        boolean isPensioner = false;

        //    мій здогад: true

        // пиши тут ↓
        boolean haveSkida = isPensioner || isStudent;
        System.out.println(haveSkida);

        // ===== Завдання 3. Кнопка "Увійти" =====
        // Показуємо, якщо користувач НЕ залогінений. Використай !
        boolean isLoggedIn = true;

        //    мій здогад: false

        // пиши тут ↓
        boolean pokaz = !isLoggedIn;
        System.out.println(pokaz);
        // ===== Завдання 4. Таблиця XOR =====
        //    мій здогад для true  ^ true  : false
        //    мій здогад для true  ^ false : true
        //    мій здогад для false ^ true  : true
        //    мій здогад для false ^ false : false

         System.out.println(true ^ true);
         System.out.println(true ^ false);
         System.out.println(false ^ true);
         System.out.println(false ^ false);


        // ===== Завдання 5. Безпечний промокод =====
        String promo = null;

        // a) Умова "промокод є І довший за 3", яка НЕ падає на null:
        // boolean isValid = ...
        // пиши тут ↓
        boolean isValid = promo != null && promo.length() > 3;

        // b) Поміняй частини місцями, запусти, запиши помилку, поверни як було
        //    помилка:Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "promo" is null
        //	at Task05.main(Task05.java:60)


        // ===== Завдання 6. Лінивий і сумлінний =====
        int c1 = 0, c2 = 0, c3 = 0, c4 = 0;
        boolean r1 = false && (++c1 > 0);
        boolean r2 = false &  (++c2 > 0);
        boolean r3 = true  || (++c3 > 0);
        boolean r4 = true  |  (++c4 > 0);

        //    мій здогад: c1 = 0, c2 = 1, c3 = 0, c4 = 1

         System.out.println("c1 = " + c1 + ", c2 = " + c2 + ", c3 = " + c3 + ", c4 = " + c4);


        // ===== Завдання 7. Пріоритет =====
        //    мій здогад для  false && true || true     : true
        //    мій здогад для  false && (true || true)   : false
        //    мій здогад для  !true || true             : true

         System.out.println(false && true || true);
         System.out.println(false && (true || true));
         System.out.println(!true || true);


        // ===== Завдання 8. Тест кнопки =====
        // Кнопка "Купити" активна, якщо товар у наявності
        // І кількість від 1 до 10 включно (тобто 1, 2 ... 10)
        boolean inStock = true;
        int quantity = 10;

        // boolean buyEnabled = ...   (три порівняння)
        //    мій здогад: true
        // пиши тут ↓
        boolean buyEnabled = inStock && (quantity >= 1 && quantity <= 10);
        System.out.println(buyEnabled);
        //    Потім перевір ще quantity = 0 і quantity = 11 — має бути false
        // вийшло false, all good


        // ===== Завдання 9. Співбесіда =====
        // "Чим відрізняється && від &?" — 2-3 речення
        //
        //    відповідь: && від & відрізняється своєю логікою перевірки, першому достатньо для зупинки перевірки щоб перша умова була false, другому ж (короткому варіанту, але чательному) по суті теж достатьно, але він все одно піде і перевірить другу умову. Основня різниця видна коли в другій умові є код який змінює якусь змінну, напримклад інкремент або дикремент стоїть, але щоб знаки стояли перед "і" щоб було видно одразу зміни.
    }
}
