// Урок 5. Логічні оператори — приклади з уроку
// Теорія: lessons/05-logic.html
public class Lesson05_Logic {

    public static void main(String[] args) {

        // ===== Порівняння дають boolean =====
        int price = 1500;
        System.out.println("price > 1000  : " + (price > 1000));    // true
        System.out.println("price == 1500 : " + (price == 1500));   // true
        System.out.println("price != 1500 : " + (price != 1500));   // false


        // ===== && — І: потрібні ОБИДВІ умови =====
        int height = 130;
        boolean hasTicket = true;
        System.out.println("На атракціон? " + (height >= 120 && hasTicket));   // true


        // ===== || — АБО: досить ОДНІЄЇ умови =====
        boolean isStudent = false;
        boolean isPensioner = true;
        System.out.println("Знижка? " + (isStudent || isPensioner));          // true


        // ===== ! — НЕ: навпаки =====
        boolean isLoggedIn = false;
        System.out.println("Показати 'Увійти'? " + !isLoggedIn);              // true


        // ===== ^ — XOR: рівно одна з двох =====
        System.out.println("true ^ true   : " + (true ^ true));     // false
        System.out.println("true ^ false  : " + (true ^ false));    // true
        System.out.println("false ^ false : " + (false ^ false));   // false


        // ===== Короткий цикл: && не дивиться далі після false =====
        String promo = null;
        boolean ok = promo != null && promo.length() > 3;   // друга частина НЕ виконується
        System.out.println("Промокод довший за 3? " + ok);                     // false, без NPE
        // boolean boom = promo.length() > 3 && promo != null;   // <- розкоментуй: NPE


        // ===== && проти & =====
        int lazy = 0;
        boolean r1 = false && (++lazy > 0);    // лінивий: ++lazy не виконався
        System.out.println("після && lazy = " + lazy);                         // 0

        int diligent = 0;
        boolean r2 = false & (++diligent > 0); // сумлінний: перевірив усе
        System.out.println("після &  diligent = " + diligent);                 // 1


        // ===== Пріоритет: && сильніший за || =====
        System.out.println("true || false && false   : " + (true || false && false));     // true
        System.out.println("(true || false) && false : " + ((true || false) && false));   // false
    }
}
