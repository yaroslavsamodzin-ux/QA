// Завдання до уроку 2. int vs Integer
// Теорія: lessons/02-int-vs-Integer.html
public class Task02 {

    public static void main(String[] args) {

        // ===== Завдання 1. Ціна з тексту =====
        // Тест прочитав зі сторінки ціну і кількість — вони прийшли ТЕКСТОМ.
        // Перетвори їх у int і виведи: "До сплати: 3000"
        String priceText = "1500";
        String quantityText = "2";

        // пиши тут ↓
//        int price = Integer.parseInt(priceText);
//        int count = Integer.parseInt(quantityText);
//        System.out.print("До сплати: " + (price * count));

        // ===== Завдання 2. Вгадай: дві коробочки по 1000 =====
//        Integer x = 1000;
//        Integer y = 1000;

        //    мій здогад для x == y      : false
        //    мій здогад для x.equals(y) : true

        // System.out.println(x == y);
        // System.out.println(x.equals(y));


        // ===== Завдання 3. Вгадай: коробочка і монетка =====
//        Integer box = 1000;
//        int coin = 1000;

        //    мій здогад для box == coin : true
        //    чому не так, як у завданні 2: autoboxing якщо порівнюються коробка і монетка - вони порівнюються до однакових типів даних і порівнюється саме значення

        // System.out.println(box == coin);


        // ===== Завдання 4. Переповнена кишеня =====
        // Візьми найбільший int, додай 1, виведи. Потім те саме з long.

        // пиши тут ↓
//        int max = Integer.MAX_VALUE;
//        System.out.println(max + 1);
//        long long_max = Integer.MAX_VALUE;
//        System.out.println(long_max + 1);
        //    чому результати різні: бо максимальна довжина у int і long різна, а при додаванні до максимального результату одиницю воно стає від'ємним, тобто максимальне число починається з мінусового значення, тиму як перетворюється на MIN_VALUE

        // ===== Завдання 5. Злови NPE =====
//         Integer discount = null;  int finalPrice = 1500 - discount;
//         Запусти, випиши назву помилки і номер рядка, потім закоментуй.

        // пиши тут ↓

        //    назва помилки: Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because "discount" is null
        //    рядок:Task02.main(Task02.java:50)


        // ===== Завдання 6. Співбесіда =====
        // "Чим відрізняється int від Integer?" — своїми словами, 2-3 речення
        //
        //    відповідь: int - це тип об'єкта, ніколи не може бути null.  Integer - це клас об'єкта, має різні штучки типу MAX_VALUE і тд. Може бути null
    }
}
