x = [1, 15, 20, 2, 3] # + 4 (2stroka)
x.append(4) # like .push 
y = len(x) # like .length 
# print(type(x))
# print(x)
# print(y)
# print(x[2])
# print(x[-1]) # will be 4, last element
# print(f"hello {x[0]}") # like template string in JS
# print(f"hello {x}" + f" hello {y}")
# if (x[0] == 1):
#     print("yes")
# else:
#     print("no")
    
# if(x[-1] == 4 and y == 6):
#     print("2yes".upper())
# else:
#     print("2no")
    
# if ((4 or 12) not in x):
#     print("3YES")
# else:
#     print("3NO".lower())


# z = [i * 2 for i in x] # like .map
# print(z)

# z = [i for i in x if i > 5] # like .filter
# print(z)

# for v in x: # like .forEach
#     y = v*2
#     if (y > 10):
#         print(y)
        
        
# x1 = [i*2 for i in x if i > 5] # like .filter + .map
# print(x1)

# b = []

# for i in x:
#     if (i >5):
#         b.append(i*20)
# print(b)
        
# for i in b:
#     print(i*2)
    

# x = input("enter: ")
# print(f"your: {x}")

# xx = [1, 2, 3, 4, 5]
# xz = any(i >= 5 for i in xx) # like .some
# xz2 = all(i >= 5 for i in xx) # like .every
# print(xz)
# print(xz2)
from meta_data import SELECTOR, TIMEOUTS, normalize, SYNONYMS

# print(normalize("Полный привод", "privod"))  # AWD
# print(TIMEOUTS["short"])  # 5
short = TIMEOUTS["short"] 
electro = SYNONYMS["palivo"]["electro"][2]
print(electro)
print(f"short: {short}")