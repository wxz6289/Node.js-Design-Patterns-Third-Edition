const counter = require("./counter.cjs");
const { count, increment } = require("./counter.cjs");

console.log(counter.count); // prints 0
counter.increment();
console.log(counter.count); // prints 1
counter.count++;
console.log(counter.count); // prints 2
counter.increment();
console.log(counter.count); // prints 3
console.log(count); // prints 3
increment();
console.log(count); // prints 4
console.log(counter.count); // prints 4