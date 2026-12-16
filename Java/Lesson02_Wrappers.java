// Урок 2. int vs Integer — примітиви й обгортки
public class Lesson02_Wrappers {

    public static void main(String[] args) {

        // ===== Дві різні коробки для числа =====
        //
        // int     — монетка в кишені. Вона завжди є, порожньою бути не може.
        // Integer — монетка в коробочці. Коробочка може бути ПОРОЖНЯ (null).

        int coinInPocket = 5;
        Integer coinInBox = 5;
        Integer emptyBox = null;          // з Integer так можна
        // int nothing = null;            // <- розкоментуй: з int так НЕ можна

        System.out.println("int: " + coinInPocket);
        System.out.println("Integer: " + coinInBox);
        System.out.println("Порожня коробочка: " + emptyBox);


        // ===== Пари "примітив — обгортка" =====
        // примітиви пишуться з маленької літери, обгортки — з великої
        //
        //   int     -> Integer        (ціле число)
        //   double  -> Double         (число з комою)
        //   boolean -> Boolean        (так / ні)
        //   char    -> Character      (одна буква)
        //   long    -> Long           (дуже велике ціле число)
        //   byte, short, float        -> Byte, Short, Float  (рідко знадобляться)


        // ===== Навіщо взагалі коробочка? =====

        // 1) Коробочка вміє "бути порожньою" — наприклад, ціну товару ще не завантажили
        Integer price = null;
        System.out.println("Ціна відома? " + (price != null));

        // 2) У коробочки є корисні кнопки (методи)
        int fromText = Integer.parseInt("42");     // текст "42" -> число 42
        System.out.println("Число з тексту + 1 = " + (fromText + 1));
        System.out.println("Найбільший int: " + Integer.MAX_VALUE);

        // 3) Списки й колекції (етап 3) приймають ТІЛЬКИ коробочки: List<Integer>, а не List<int>


        // ===== Autoboxing — Java сама пакує й розпаковує =====

        Integer packed = 10;          // autoboxing:  монетку поклали в коробочку
        int unpacked = packed;        // unboxing:    дістали монетку з коробочки
        System.out.println("Запаковано і розпаковано: " + unpacked);


        // ===== ПАСТКА 1: == порівнює коробочки, а не монетки =====
        //
        // == для Integer питає: "це та сама коробочка?"
        // equals питає:         "в коробочках однакові монетки?"
        //
        // Java тримає ГОТОВІ коробочки для чисел від -128 до 127 і видає всім ту саму.
        // Для більших чисел пакує нову коробочку щоразу.

        Integer a = 127, b = 127;
        System.out.println("127 == 127 ? " + (a == b));            // true  — та сама готова коробочка
        Integer c = 128, d = 128;
        System.out.println("128 == 128 ? " + (c == d));            // false — дві різні коробочки!
        System.out.println("128 equals 128 ? " + c.equals(d));     // true  — монетки однакові

        // Правило: обгортки порівнюємо через equals, примітиви — через ==


        // ===== ПАСТКА 2: розпакувати порожню коробочку =====
        // Розкоментуй два рядки нижче й запусти — побачиш NullPointerException,
        // найчастішу помилку в Java (і в автотестах теж)

        // Integer nothing = null;
        // int boom = nothing;
    }
}
