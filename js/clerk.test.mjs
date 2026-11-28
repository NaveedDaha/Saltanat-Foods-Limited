import assert from "node:assert/strict";
import test from "node:test";
import { fillGaps, handoffText, messageFromFields, start, turn } from "./clerk.js";

test("greeting asks for today's gur in Urdu and states no price", () => {
  const opened = start();
  const text = opened.speech.messages.join(" ");
  assert.match(text, /خشک میوہ گڑ/);
  assert.match(text, /قیمت/);
  assert.equal(opened.speech.complete, false);
  assert.doesNotMatch(text, /\d/);
});

test("a full Urdu home order ends with a WhatsApp handoff and no price", () => {
  let state = start().state;
  state = turn(state, "سادہ گڑ", "web").state;
  state = turn(state, "ایک کلو", "web").state;
  state = turn(state, "گھر", "web").state;
  state = turn(state, "احمد علی", "web").state;
  state = turn(state, "03283229321", "web").state;
  const done = turn(state, "ماڈل ٹاؤن، گھر نمبر 12", "web");
  assert.equal(done.speech.complete, true);
  assert.equal(done.state.product, "Plain gur");
  assert.equal(done.state.weight, "1 kg");
  assert.equal(done.state.buyer, "home");
  assert.match(done.speech.handoff, /سادہ گڑ/);
  assert.match(done.speech.handoff, /Please tell me the price and delivery|برائے مہربانی قیمت/);
  assert.doesNotMatch(done.speech.messages.join(" "), /Rs|PKR|روپے\s*\d/);
});

test("one sentence can carry product and weight", () => {
  const step = turn(start().state, "1 kg shakkar for home", "web");
  assert.equal(step.state.product, "Shakkar");
  assert.equal(step.state.weight, "1 kg");
  assert.equal(step.state.buyer, "home");
  assert.match(step.speech.messages.join(" "), /نام/);
});

test("a future oil is not sold", () => {
  const step = turn(start().state, "سرسوں کا تیل چاہیے", "web");
  assert.equal(step.state.product, "");
  assert.equal(step.state.interest, "Mustard oil");
  assert.match(step.speech.messages.join(" "), /ابھی پیک نہیں/);
  assert.equal(step.speech.complete, false);
});

test("price, delivery, and guarantee questions stay inside the house rules", () => {
  const price = turn(start().state, "قیمت کیا ہے؟", "web");
  assert.match(price.speech.messages.join(" "), /قیمت یہاں طے نہیں/);
  assert.doesNotMatch(price.speech.messages.join(" "), /\d/);
  const delivery = turn(start().state, "کیا گھر ڈلیوری ہے؟", "web");
  assert.match(delivery.speech.messages.join(" "), /دروازے تک/);
  assert.equal(delivery.state.buyer, "");
  const guarantee = turn(start().state, "money back guarantee?", "web");
  assert.match(guarantee.speech.messages.join(" "), /رقم واپس/);
});

test("a website form becomes a bilingual WhatsApp message", () => {
  const text = messageFromFields({
    name: "Saima",
    phone: "03001234567",
    buyer: "A business",
    product: "Desi dry fruits gur",
    weight: "2 kg",
    address: "Karachi shop"
  });
  assert.match(text, /خشک میوہ گڑ/);
  assert.match(text, /Product: Desi dry fruits gur/);
  assert.match(text, /Ordering as: A business/);
  assert.match(text, /Weight: 2 kg/);
});

test("the model may fill only empty, known fields", () => {
  const state = fillGaps(start().state, {
    product: "Plain gur",
    weight: "500 g",
    buyer: "business",
    name: "Naveed",
    address: "Shop 4"
  });
  assert.equal(state.product, "Plain gur");
  assert.equal(state.weight, "500 g");
  assert.equal(state.buyer, "business");
  const poisoned = fillGaps(state, { product: "Gold bars", weight: "9 kg", buyer: "home" });
  assert.equal(poisoned.product, "Plain gur");
  assert.equal(poisoned.weight, "500 g");
  assert.equal(poisoned.buyer, "business");
  assert.match(handoffText(state), /Plain gur/);
});

test("a form message already contains the order, so WhatsApp confirms it", () => {
  const text = messageFromFields({
    name: "Saima",
    phone: "03001234567",
    buyer: "A home",
    product: "Plain gur",
    weight: "1 kg",
    address: "House 12, Model Town"
  });
  const done = turn(start().state, text, "whatsapp");
  assert.equal(done.state.product, "Plain gur");
  assert.equal(done.state.buyer, "home");
  assert.equal(done.state.name, "Saima");
  assert.equal(done.speech.complete, true);
  assert.match(done.speech.messages.join(" "), /آرڈر تیار/);
});

test("a home order of gur is 1, 2, or 3 kg, and over 10 kg is free", () => {
  let state = turn(start().state, "شکر", "web").state;
  const sizes = turn(state, "گھر", "web");
  assert.deepEqual(sizes.speech.chips.map((chip) => chip.send), ["1 kg", "2 kg", "3 kg"]);
  assert.match(sizes.speech.messages.join(" "), /1 کلو، 2 کلو، یا 3 کلو/);

  const rejected = turn(sizes.state, "5 kg", "web");
  assert.equal(rejected.state.weight, "");
  assert.equal(rejected.speech.complete, false);

  const small = turn(sizes.state, "2kg", "web");
  assert.equal(small.state.weight, "2 kg");
  assert.match(sizes.speech.messages.join(" "), /10 کلو سے زیادہ آرڈر پر ڈلیوری مفت/);
  assert.equal(small.speech.complete, false);

  let large = sizes.state;
  large = turn(large, "12 kg", "web").state;
  large = turn(large, "احمد علی", "web").state;
  large = turn(large, "03001234567", "web").state;
  const done = turn(large, "House 4", "web");
  assert.equal(done.speech.complete, true);
  assert.match(done.speech.handoff, /ڈلیوری مفت ہے/);
  assert.match(done.speech.handoff, /Delivery: free, this order is over 10 kg/);
});

test("ten kilograms is not over ten, so delivery is not free", () => {
  let state = turn(start().state, "plain gur", "web").state;
  state = turn(state, "دکان", "web").state;
  state = turn(state, "10 kg", "web").state;
  state = turn(state, "احمد علی", "web").state;
  const done = turn(Object.assign(state, { phone: "03001234567" }), "Shop 2", "whatsapp");
  assert.equal(done.speech.complete, true);
  assert.match(done.speech.handoff, /Delivery: free when the order is over 10 kg/);
  assert.doesNotMatch(done.speech.handoff, /this order is over 10 kg/);
});

test("WhatsApp already knows the phone, so it asks for the address next", () => {
  const begun = start().state;
  begun.phone = "+923001234567";
  let state = turn(begun, "شکر", "whatsapp").state;
  state = turn(state, "2 kg", "whatsapp").state;
  state = turn(state, "دکان", "whatsapp").state;
  const named = turn(state, "احمد", "whatsapp");
  assert.match(named.speech.messages.join(" "), /دکان کا نام/);
  assert.equal(named.speech.complete, false);
});
