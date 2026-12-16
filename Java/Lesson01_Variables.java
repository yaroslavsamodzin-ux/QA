// Урок 1. Змінні і типи даних
// Запуск: java Lesson01_Variables.java
public class Lesson01_Variables {

    public static void main(String[] args) {

        // Змінна — коробка з наліпкою.
        // Наліпка складається з двох частин: ЩО можна класти (тип) і ЯК звати коробку (назва).
        //
        //   тип    назва   =  що кладемо
        int       apples  =  5;

        System.out.println("Яблук: " + apples);

        // Вміст коробки можна замінити — але тільки на те саме "що можна класти"
        apples = 7;
        System.out.println("Тепер яблук: " + apples);

//         apples = "багато";   // <- розкоментуй цей рядок: Java не дасть покласти текст у коробку для чисел


        // ===== Основні коробки =====

        int age = 30;                  // ціле число: 5, -3, 1000
        double price = 19.99;          // число з комою (у Java пишемо крапку!)
        boolean isRaining = false;     // тільки два варіанти: true (так) або false (ні)
        char letter = 'Я';             // ОДНА буква — в одинарних лапках ' '
        String name = "Ярослав";       // текст будь-якої довжини — в подвійних лапках " "
                                       // String з великої літери — до цього ще повернемось

        System.out.println("Вік: " + age);
        System.out.println("Ціна: " + price);
        System.out.println("Дощ іде? " + isRaining);
        System.out.println("Буква: " + letter);
        System.out.println("Ім'я: " + name);


        // ===== Знак + з текстом "склеює" =====

        System.out.println("Мені " + age + " років");   // текст + число = текст
        System.out.println(2 + 3);                      // число + число = 5
        System.out.println("2" + 3);                    // текст + число = "23", а не 5!


        // ===== final — коробка з замком =====
        // Поклав один раз — і більше не поміняєш

        final int DAYS_IN_WEEK = 7;
        // DAYS_IN_WEEK = 8;   // <- розкоментуй: Java не дасть
        System.out.println("Днів у тижні: " + DAYS_IN_WEEK);
    }
}
