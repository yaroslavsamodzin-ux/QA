// Завдання до уроку 3. Примітивні vs посилальні типи
// Теорія: lessons/03-primitive-vs-reference.html
import java.util.Arrays;

public class Task03 {

    public static void main(String[] args) {

        // ===== Завдання 1. Розсортуй =====
        // Біля кожної змінної допиши: примітив чи посилання
        int count = 3;                  //примітив
        String title = "Фокстрот";      //посилання
        double price = 999.99;          //примітив
        Integer discount = 10;          //посилання
        boolean inStock = true;         //примітив
        int[] sizes = {38, 39, 40};     //посилання
        char grade = 'A';               //примітив
        Long orderId = 123456L;         //посилання


        // ===== Завдання 2. Вгадай: копія монетки =====
        int stock = 10;
        int reserved = stock;
        reserved = 3;

        //    мій здогад, що в stock: 10

         System.out.println("stock = " + stock);


        // ===== Завдання 3. Вгадай: копія записки =====
        int[] cartPrices = {1500, 300, 50};
        int[] backup = cartPrices;
        backup[0] = 0;

        //    мій здогад, що надрукує cartPrices: {0, 300, 50}

         System.out.println("cartPrices = " + Arrays.toString(cartPrices));


        // ===== Завдання 4. Вгадай: переписана записка =====
        String city = "Київ";
        String delivery = city;
        delivery = "Львів";

        //    мій здогад, що в city: "Київ"
        //    чому не так, як у завданні 3 (словами "записка" і "полиця"):бо в завданні 3 ми мали масив, а змінивати вміст на полиці масиву можна, а он змінювати вміст на полиці об'єкту - ні.

         System.out.println("city = " + city);


        // ===== Завдання 5. Тест із пасткою =====
        // Заголовок прийшов зі сторінки — це завжди НОВА полиця, тому тут new String
        String actualTitle = new String("Кошик");
        String expectedTitle = "Кошик";

        // Розкоментуй, запусти — тест "падає". Потім полагодь порівняння.
         System.out.println("Тест пройшов? " + (actualTitle.equals(expectedTitle)));


        // ===== Завдання 6. Порожня записка =====
        String promoCode = null;

        // a) Розкоментуй, запусти, запиши назву помилки, потім закоментуй назад
//         System.out.println(promoCode.length());
        //    назва помилки:Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "promoCode" is null
        //	at Task03.main(Task03.java:65)

        // b) Захищена версія: нема промокоду -> "Промокод не введено", є -> його довжина
        // пиши тут ↓
        if (promoCode == null){
            System.out.println("Промокод не введено");
        } else {
            System.out.println(promoCode.length());
        }

        // ===== Завдання 7. Співбесіда =====
        // "Чим посилальні типи відрізняються від примітивних?" — 3-4 речення
        //
        //    відповідь: посилальні типи можуть бути null, мають "кнопки", не можуть змінювати данні на полиці, тільки якщо це не масив, завжди пишуться з великої літери або з квадратними дужками. примітиви не можуть бути null, вони можуть бути false or 0, не мають кнопок, завжди пишуться з маленької літери.
    }
}
