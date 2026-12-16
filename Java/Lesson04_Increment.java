// Урок 4. Інкремент і декремент — приклади з уроку
// Теорія: lessons/04-increment.html
public class Lesson04_Increment {

    public static void main(String[] args) {

        // ===== Три способи додати 1 =====
        int clicks = 0;
        clicks = clicks + 1;     // довго
        clicks += 1;             // коротше
        clicks++;                // найкоротше
        System.out.println("clicks = " + clicks);                 // 3


        // ===== Окремим рядком — різниці нема =====
        int a = 5;
        int b = 5;
        a++;
        ++b;
        System.out.println("a = " + a + ", b = " + b);            // a = 6, b = 6


        // ===== Всередині виразу — різниця є =====
        int x = 5;
        int post = x++;          // спершу віддали 5, потім x став 6
        System.out.println("post = " + post + ", x = " + x);      // post = 5, x = 6

        int y = 5;
        int pre = ++y;           // спершу y став 6, потім віддали 6
        System.out.println("pre = " + pre + ", y = " + y);        // pre = 6, y = 6


        // ===== Декремент — те саме, тільки -1 =====
        int lives = 3;
        System.out.println("lives-- друкує " + lives--);          // 3
        System.out.println("а тепер lives = " + lives);           // 2
        System.out.println("--lives друкує " + --lives);          // 1


        // ===== Пастка: i = i++ =====
        int i = 5;
        i = i++;
        System.out.println("i = i++  ->  i = " + i);              // 5 (!)


        // ===== Пастка: кілька ++ в одному виразі =====
        int n = 5;
        int result = n++ + ++n;  // 5 + 7
        System.out.println("n++ + ++n = " + result + ", n = " + n);  // 12, n = 7


        // ===== ++ працює і з char =====
        char letter = 'A';
        letter++;
        System.out.println("letter = " + letter);                 // B


        // ===== Інші короткі записи =====
        int price = 100;
        price -= 10;   System.out.println("price -= 10  -> " + price);   // 90
        price *= 2;    System.out.println("price *= 2   -> " + price);   // 180
        price /= 3;    System.out.println("price /= 3   -> " + price);   // 60
    }
}
