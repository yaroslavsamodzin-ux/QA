// Урок 3. Примітивні vs посилальні типи — приклади з уроку
// Теорія: lessons/03-primitive-vs-reference.html
import java.util.Arrays;

public class Lesson03_Reference {

    public static void main(String[] args) {

        // ===== Копіюємо монетку: дві незалежні копії =====
        int a = 5;
        int b = a;
        b = 99;
        System.out.println("a = " + a + ", b = " + b);          // a = 5, b = 99


        // ===== Копіюємо записку: одна полиця на двох =====
        int[] shelfA = {1, 2, 3};
        int[] shelfB = shelfA;          // скопіювали ЗАПИСКУ, не полицю
        shelfB[0] = 99;                 // змінили річ на полиці
        System.out.println("shelfA = " + Arrays.toString(shelfA));   // [99, 2, 3]


        // ===== Переписати записку ≠ змінити річ =====
        String cat = "кіт";
        String copy = cat;              // дві записки на той самий "кіт"
        copy = "пес";                   // copy тепер веде на ІНШУ полицю
        System.out.println("cat = " + cat + ", copy = " + copy);     // cat = кіт, copy = пес


        // ===== Кнопки є тільки в об'єктів =====
        String name = "Ярослав";
        System.out.println("Довжина імені: " + name.length());        // 7
        System.out.println("Великими: " + name.toUpperCase());        // ЯРОСЛАВ


        // ===== == порівнює записки, equals — вміст =====
        String s1 = "привіт";
        String s2 = new String("привіт");     // new — примусово нова полиця
        System.out.println("s1 == s2 ? " + (s1 == s2));               // false
        System.out.println("s1.equals(s2) ? " + s1.equals(s2));       // true


        // ===== Метод отримує КОПІЮ записки =====
        int price = 100;
        addDiscount(price);
        System.out.println("price після методу: " + price);            // 100 — не змінилась

        int[] prices = {100, 200};
        addDiscountToShelf(prices);
        System.out.println("prices після методу: " + Arrays.toString(prices));  // [90, 200]


        // ===== Порожня записка і NullPointerException =====
        String city = null;
        if (city != null) {
            System.out.println(city.length());
        } else {
            System.out.println("Міста ще нема — кнопку не натискаємо");
        }
        // System.out.println(city.length());   // <- розкоментуй: NullPointerException
    }

    // Метод отримує копію монетки — міняє тільки свою копію
    static void addDiscount(int value) {
        value = value - 10;
    }

    // Метод отримує копію записки — але веде вона на ту саму полицю
    static void addDiscountToShelf(int[] values) {
        values[0] = values[0] - 10;
    }
}
