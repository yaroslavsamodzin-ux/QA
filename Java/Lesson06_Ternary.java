// Урок 6. Тернарний оператор ? : — приклади з уроку
// Теорія: lessons/06-ternary.html
public class Lesson06_Ternary {

    public static void main(String[] args) {

        // ===== Як читати: умова ? якщоТак : якщоНі =====
        boolean isRaining = true;
        String take = isRaining ? "парасолька" : "кепка";
        System.out.println("Беремо: " + take);                         // парасолька


        // ===== Те саме через if-else — довше =====
        String take2;
        if (isRaining) {
            take2 = "парасолька";
        } else {
            take2 = "кепка";
        }
        System.out.println("Беремо (if): " + take2);                   // парасолька


        // ===== Приклад з тестів =====
        int failed = 0;
        String status = failed == 0 ? "PASSED" : "FAILED";
        System.out.println("Статус: " + status);                       // PASSED

        int a = 7, b = 12;
        int max = a > b ? a : b;
        System.out.println("Більше: " + max);                          // 12


        // ===== Виконується ТІЛЬКИ одна гілка =====
        int yes = 0, no = 0;
        int r = true ? ++yes : ++no;
        System.out.println("yes = " + yes + ", no = " + no);           // yes = 1, no = 0


        // ===== Захист від null =====
        String userName = null;
        String hello = "Привіт, " + (userName != null ? userName : "Гість");
        System.out.println(hello);                                     // Привіт, Гість


        // ===== Вкладений тернарний — оцінка =====
        int score = 75;
        String grade = score >= 90 ? "A"
                     : score >= 60 ? "B"
                     : "C";
        System.out.println("Оцінка: " + grade);                        // B


        // ===== Пастка 1: дужки при склеюванні рядка =====
        boolean passed = true;
        System.out.println("Результат: " + (passed ? "OK" : "FAIL"));  // Результат: OK
        // System.out.println("Результат: " + passed ? "OK" : "FAIL"); // <- розкоментуй: помилка компіляції


        // ===== Пастка 2: числа різних типів =====
        System.out.println(true ? 1 : 2.0);                            // 1.0 — а не 1!


        // ===== Пастка 3: Integer + int = розпакування =====
        Integer discount = null;
        Integer safe = true ? discount : Integer.valueOf(0);           // обидві гілки Integer
        System.out.println("safe = " + safe);                          // null
        // Integer boom = true ? discount : 0;                         // <- розкоментуй: NPE
    }
}
