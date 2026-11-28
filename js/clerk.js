const SALE = [
  {
    name: "Desi dry fruits gur",
    urdu: "خشک میوہ گڑ",
    test: /خشک\s*میو|dry\s*fruit|mewa|میوہ/i
  },
  {
    name: "Shakkar",
    urdu: "شکر",
    test: /shakkar|shakar|شکر(?!یہ)/i
  },
  {
    name: "A mix of the gur range",
    urdu: "گڑ کی ملاوٹ",
    test: /mix of the gur|ملاوٹ|تینوں/i
  },
  {
    name: "Plain gur",
    urdu: "سادہ گڑ",
    test: /سادہ\s*گڑ|plain\s*gur|(?:^|[\s,،])gur(?:[\s,،.]|$)/i
  }
];

const FUTURE = [
  { name: "Mustard oil", urdu: "سرسوں کا تیل", test: /mustard|sarson|سرسوں/i },
  { name: "Sesame oil", urdu: "تل کا تیل", test: /sesame|تل کا تیل|(?:^|[\s,،])til(?:[\s,،.]|$)/i },
  { name: "Groundnut oil", urdu: "مونگ پھلی کا تیل", test: /groundnut|moong\s*phali|moongphali|مونگ\s*پھلی/i },
  { name: "Desi ghee", urdu: "دیسی گھی", test: /ghee|گھی/i },
  { name: "Honey", urdu: "شہد", test: /honey|shehed|شہد/i },
  { name: "Dates", urdu: "کھجور", test: /khajoor|کھجور|(?:^|[\s,،])dates(?:[\s,،.]|$)/i }
];

const NOTIFY_LINE = "Tell me when the future range arrives";

const UNITS = "کلو\\s*گرام|کلو|kgs|kg|kilo(?:gram)?s?|گرام|grams?|gm|(?<![a-z])g(?![a-z])|پاؤ|pao";
const WORD_WEIGHTS = [
  ["1.5", /ڈیڑھ|derh|dairh/i],
  ["0.5", /آدھا|aadha|adha/i],
  ["1", /ایک|aik|(?:^|[\s,،])ek(?:[\s,،]|$)/i],
  ["2", /دو|(?:^|[\s,،])do(?:[\s,،]|$)/i],
  ["3", /تین|teen/i],
  ["4", /چار|(?:^|[\s,،])char(?:[\s,،]|$)/i],
  ["5", /پانچ|paanch|panch/i]
];

export function emptyState() {
  return {
    product: "",
    weight: "",
    rejectedWeight: "",
    buyer: "",
    name: "",
    phone: "",
    address: "",
    interest: "",
    notifyOnly: false,
    suggestedName: "",
    declinedSuggestion: false,
    greeted: false
  };
}

export function start() {
  const state = emptyState();
  const speech = speak(state, "web", null, true);
  state.greeted = true;
  return { state, speech };
}

export function turn(state, text, channel) {
  const current = Object.assign(emptyState(), state);
  const incoming = String(text || "").trim();
  const includeWelcome = !current.greeted;
  const question = labeled(incoming, "product|سامان") ? null : detectQuestion(incoming);

  if (!incoming) {
    const speech = speak(current, channel, null, includeWelcome);
    current.greeted = true;
    return { state: current, speech };
  }

  if (isGreetingOnly(incoming) && !current.product && !current.interest) {
    const speech = speak(current, channel, null, true);
    current.greeted = true;
    return { state: current, speech };
  }

  const expecting = question ? "" : nextField(current, channel);
  const found = extract(incoming, expecting);
  if (found.product) current.product = found.product;
  if (found.weight) {
    current.weight = found.weight;
    current.rejectedWeight = "";
  }
  if (found.buyer) current.buyer = found.buyer;
  if (found.name) current.name = found.name;
  if (found.phone) current.phone = found.phone;
  if (found.address) current.address = found.address;
  if (found.interest) current.interest = found.interest;
  if (found.notifyOnly) current.notifyOnly = true;
  if (found.declinedSuggestion) current.declinedSuggestion = true;

  if (
    expecting === "name" &&
    !current.name &&
    current.suggestedName &&
    !current.declinedSuggestion &&
    /^(جی|ہاں|han|haan|yes|ji|صحیح)$/i.test(incoming)
  ) {
    current.name = current.suggestedName;
  }

  if (isNotifyOnly(incoming) && !current.product) current.notifyOnly = true;
  if (current.buyer === "home" && onSale(current.product) && current.weight && !homeQuantity(current.weight)) {
    current.rejectedWeight = current.weight;
    current.weight = "";
  }
  const speech = speak(current, channel, question, includeWelcome);
  current.greeted = true;
  return { state: current, speech };
}

export function fillGaps(state, extra) {
  const current = Object.assign(emptyState(), state);
  if (!extra) return current;
  const sale = saleByName(extra.product);
  const future = futureByName(extra.product) || futureByName(extra.interest);
  if (!current.product && sale) current.product = sale.name;
  if (!current.interest && future) current.interest = future.name;
  if (!current.weight && cleanWeight(extra.weight)) current.weight = cleanWeight(extra.weight);
  if (!current.buyer && (extra.buyer === "home" || extra.buyer === "business")) current.buyer = extra.buyer;
  if (!current.name && isPersonName(extra.name)) current.name = extra.name.trim();
  if (!current.phone && extra.phone) current.phone = String(extra.phone).trim();
  if (!current.address && extra.address && String(extra.address).trim().length > 3) {
    current.address = String(extra.address).trim();
  }
  return current;
}

export function handoffText(state) {
  const lines = ["السلام علیکم، سالتنات فوڈز۔", ""];
  if (state.product) {
    lines.push("یہ آرڈر ہے:");
    lines.push("سامان: " + urduName(state.product) + " (" + state.product + ")");
    lines.push("وزن: " + (state.weight || "نہیں بتایا گیا"));
    lines.push("آرڈر: " + (state.buyer === "business" ? "دکان" : "گھر"));
    lines.push(deliveryClause(state.weight));
  } else if (state.interest) {
    lines.push("یہ ابھی پیک نہیں۔ جب آئے تو بتا دیجیے۔");
    lines.push("دلچسپی: " + urduName(state.interest) + " (" + state.interest + ")");
  }
  if (state.name) lines.push("نام: " + state.name);
  if (state.phone) lines.push("فون: " + state.phone);
  if (state.address) lines.push("پتہ: " + state.address);
  lines.push("", "برائے مہربانی قیمت اور ڈلیوری بتا دیں۔");
  lines.push(
    "",
    "Name: " + (state.name || ""),
    "Phone: " + (state.phone || ""),
    "Ordering as: " + (state.buyer === "business" ? "A business" : state.buyer === "home" ? "A home" : ""),
    "Product: " + (state.product || state.interest || ""),
    "Weight: " + (state.weight || ""),
    "Delivery: " + (freeDelivery(state.weight) ? "free, this order is over 10 kg" : "free when the order is over 10 kg"),
    "Note: " + (state.address || "")
  );
  return lines.join("\n");
}

export function messageFromFields(fields) {
  const state = emptyState();
  const named = mapNamed(fields.product || "");
  if (named.kind === "future" || fields.product === NOTIFY_LINE) {
    state.interest = named.name || fields.product || "";
    if (fields.product === NOTIFY_LINE) state.notifyOnly = true;
  } else if (named.kind === "sale") {
    state.product = named.name;
  } else if (fields.product) {
    state.product = String(fields.product).trim();
  }
  state.weight = (fields.weight || "").trim();
  if (/business|دکان|shop/i.test(fields.buyer || "")) state.buyer = "business";
  else if (fields.buyer) state.buyer = "home";
  state.name = (fields.name || "").trim();
  state.phone = (fields.phone || "").trim();
  state.address = (fields.address || "").trim();
  return handoffText(state);
}

function speak(state, channel, question, includeWelcome) {
  const messages = [];
  const opening = includeWelcome && !state.product && !state.interest && !state.notifyOnly;
  if (opening) {
    messages.push(
      "السلام علیکم۔ میں سالتنات فوڈز کا آرڈر ڈیسک ہوں۔ آج نوابی گڑ موجود ہے: خشک میوہ گڑ، سادہ گڑ، اور شکر۔ گھر کا آرڈر دروازے تک آتا ہے۔ قیمت ہم خود بتا دیں گے۔ آپ کیا لینا چاہتے ہیں؟"
    );
  } else if (includeWelcome) {
    messages.push("السلام علیکم۔");
  }
  if (question) messages.push(answerFor(question));
  if (state.interest && !state.product && !state.notifyOnly) {
    messages.push(futureLine(state.interest));
  }

  const field = nextField(state, channel);
  if (opening && field === "product") {
    return {
      messages: unique(messages),
      chips: chipsFor("product", state),
      complete: false,
      handoff: null
    };
  }
  if (!field) {
    messages.push(doneLine(state, channel));
    return {
      messages: unique(messages),
      chips: [],
      complete: true,
      handoff: handoffText(state)
    };
  }

  messages.push(askFor(field, state));
  return {
    messages: unique(messages),
    chips: chipsFor(field, state),
    complete: false,
    handoff: null
  };
}

function nextField(state, channel) {
  if (state.notifyOnly) {
    if (!state.name) return "name";
    if (channel !== "whatsapp" && !state.phone) return "phone";
    return "";
  }
  if (!state.product) return "product";
  if (!state.buyer) return "buyer";
  if (!state.weight) return "weight";
  if (!state.name) return "name";
  if (channel !== "whatsapp" && !state.phone) return "phone";
  if (!state.address) return "address";
  return "";
}

function askFor(field, state) {
  if (field === "product") return "آپ کیا لینا چاہتے ہیں؟ خشک میوہ گڑ، سادہ گڑ، یا شکر۔";
  if (field === "buyer") return "یہ گھر کے لیے ہے یا دکان کے لیے؟";
  if (field === "weight" && state.buyer === "home") {
    return "گھر کی ڈلیوری 1 کلو، 2 کلو، یا 3 کلو میں ہے۔ 10 کلو سے زیادہ آرڈر پر ڈلیوری مفت ہے۔";
  }
  if (field === "weight") return urduName(state.product) + " کا وزن کلو میں لکھ دیں۔ 10 کلو سے زیادہ آرڈر پر ڈلیوری مفت ہے۔";
  if (field === "name" && state.suggestedName && !state.declinedSuggestion) {
    return "کیا آپ کا نام " + state.suggestedName + " ہے؟";
  }
  if (field === "name") return "آپ کا نام لکھ دیں، تاکہ آرڈر آپ کے نام سے رہے۔";
  if (field === "phone") return "اپنا فون یا واٹس ایپ نمبر لکھ دیں۔";
  if (state.buyer === "business") return "دکان کا نام اور پتہ لکھ دیں۔";
  return "گھر کا پتہ لکھ دیں۔ آرڈر دروازے تک پہنچے گا۔";
}

function chipsFor(field, state) {
  if (field === "product") {
    return [
      { label: "خشک میوہ گڑ", send: "خشک میوہ گڑ" },
      { label: "سادہ گڑ", send: "سادہ گڑ" },
      { label: "شکر", send: "شکر" }
    ];
  }
  if (field === "buyer") {
    return [
      { label: "گھر", send: "گھر" },
      { label: "دکان", send: "دکان" }
    ];
  }
  if (field === "weight" && state.buyer === "home") {
    return [
      { label: "1 کلو", send: "1 kg" },
      { label: "2 کلو", send: "2 kg" },
      { label: "3 کلو", send: "3 kg" }
    ];
  }
  if (field === "name" && state.suggestedName && !state.declinedSuggestion) {
    return [
      { label: "جی", send: "جی" },
      { label: "نہیں", send: "نہیں" }
    ];
  }
  return [];
}

function doneLine(state, channel) {
  if (state.notifyOnly || (!state.product && state.interest)) {
    const lead = "ٹھیک ہے۔ جب " + urduName(state.interest || "باقی چیزیں") + " پیک ہو گی تو آپ کے نام سے بتا دیں گے۔";
    return channel === "whatsapp"
      ? lead
      : lead + " نیچے والا بٹن دبائیں، پھر واٹس ایپ میں بھیج دیں۔";
  }
  const summary =
    "آپ کا آرڈر تیار ہے۔ " +
    urduName(state.product) +
    "، " +
    state.weight +
    "، " +
    (state.buyer === "business" ? "دکان" : "گھر") +
    " کے لیے، نام " +
    state.name +
    "۔ " +
    deliveryClause(state.weight) +
    " قیمت گھر خود بتا دے گا۔ اگر کھانا ویسا نہ ہو جیسا بتایا تھا، رقم واپس ہو گی۔";
  return channel === "whatsapp"
    ? summary + " قیمت اسی چیٹ پر آئے گی۔"
    : summary + " ابھی یہ پیغام گھر تک نہیں گیا۔ نیچے والا بٹن دبائیں، پھر واٹس ایپ میں بھیج دیں۔";
}

function answerFor(question) {
  if (question === "price") {
    return "قیمت یہاں طے نہیں ہوتی۔ وزن کے ساتھ آرڈر نوٹ ہو جائے، اور گھر واٹس ایپ پر قیمت بتا دے گا۔";
  }
  if (question === "delivery") {
    return "گھر کا آرڈر دروازے تک پہنچتا ہے، 1 کلو، 2 کلو، یا 3 کلو۔ 10 کلو سے زیادہ آرڈر پر ڈلیوری مفت ہے۔ دکان کا آرڈر بھی ہو سکتا ہے۔";
  }
  if (question === "guarantee") {
    return "اگر کھانا ویسا نہ ہو جیسا ہم نے بتایا تھا، رقم واپس ہو گی۔ آرڈر آپ کے نام سے آئے۔";
  }
  return "آج تین چیزیں موجود ہیں: خشک میوہ گڑ، سادہ گڑ، اور شکر۔ سرسوں کا تیل، تل کا تیل، مونگ پھلی کا تیل، دیسی گھی، شہد، اور کھجور ابھی پیک نہیں ہوئیں۔";
}

function futureLine(name) {
  return urduName(name) + " ابھی پیک نہیں ہوا۔ جب تیار ہو گا تو بتا دیں گے۔ آج خشک میوہ گڑ، سادہ گڑ، یا شکر منگوا سکتے ہیں۔";
}

function extract(text, expecting) {
  const found = {
    product: "",
    weight: "",
    buyer: "",
    name: "",
    phone: "",
    address: "",
    interest: "",
    notifyOnly: false,
    declinedSuggestion: false
  };
  const labeledProduct = labeled(text, "product|سامان");
  const labeledWeight = labeled(text, "weight|وزن");
  const labeledBuyer = labeled(text, "ordering as|آرڈر");
  const labeledName = labeled(text, "name|نام");
  const labeledPhone = labeled(text, "phone|فون");
  const labeledAddress = labeled(text, "note|address|پتہ");

  const productSource = labeledProduct || text;
  const named = mapNamed(productSource);
  if (named.kind === "sale") found.product = named.name;
  if (named.kind === "future") found.interest = named.name;
  if (/tell me when the future range arrives|جب آئے تو بتانا|صرف اطلاع/i.test(productSource)) {
    found.notifyOnly = true;
    if (!found.interest) found.interest = NOTIFY_LINE;
  }

  found.weight = cleanWeight(labeledWeight) || findWeight(text);
  found.buyer = buyerFrom(labeledBuyer) || buyerFrom(text);
  found.phone = labeledPhone || findPhone(text);

  const nameFromLabel = labeledName || nameFromPhrase(text);
  if (nameFromLabel && isPersonName(nameFromLabel)) found.name = nameFromLabel;

  if (labeledAddress) found.address = labeledAddress;
  else if (expecting === "address" && !detectQuestion(text)) found.address = text.trim();

  if (expecting === "name" && !found.name && isPersonName(text) && !found.product && !found.weight) {
    found.name = text.trim();
  }
  if (expecting === "phone" && !found.phone) found.phone = text.trim();
  if (expecting === "name" && /^(نہیں|nahi|nahin|no)$/i.test(text.trim())) found.declinedSuggestion = true;

  if (found.product === "Plain gur" && /dry\s*fruit|خشک\s*میو|میوہ/i.test(text)) {
    found.product = "Desi dry fruits gur";
  }
  return found;
}

function mapNamed(value) {
  const text = String(value || "").trim();
  if (!text) return { kind: "", name: "" };
  if (text === NOTIFY_LINE) return { kind: "future", name: NOTIFY_LINE };
  const sale = SALE.find(function (item) { return item.name.toLowerCase() === text.toLowerCase() || item.test.test(text); });
  if (sale) return { kind: "sale", name: sale.name };
  const future = FUTURE.find(function (item) { return item.name.toLowerCase() === text.toLowerCase() || item.test.test(text); });
  if (future) return { kind: "future", name: future.name };
  return { kind: "", name: "" };
}

function onSale(name) {
  return SALE.some(function (item) { return item.name === name; });
}

function kilos(weight) {
  const match = String(weight || "").trim().match(/^(\d+(?:\.\d+)?)\s*kg$/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function homeQuantity(weight) {
  const kg = kilos(weight);
  return kg === 1 || kg === 2 || kg === 3 || (kg != null && kg > 10);
}

function freeDelivery(weight) {
  const kg = kilos(weight);
  return kg != null && kg > 10;
}

function deliveryClause(weight) {
  return freeDelivery(weight)
    ? "ڈلیوری مفت ہے، کیونکہ یہ آرڈر 10 کلو سے زیادہ ہے۔"
    : "10 کلو سے زیادہ آرڈر پر ڈلیوری مفت ہے۔";
}

function findWeight(text) {
  const digit = text.match(new RegExp("(\\d+(?:[.,]\\d+)?)\\s*(" + UNITS + ")", "i"));
  if (digit) return formatWeight(digit[1], digit[2]);
  for (let i = 0; i < WORD_WEIGHTS.length; i += 1) {
    const amount = WORD_WEIGHTS[i][0];
    const word = WORD_WEIGHTS[i][1];
    const match = text.match(new RegExp(word.source + "\\s*(" + UNITS + ")", "i"));
    if (match) return formatWeight(amount, match[1]);
  }
  return "";
}

function formatWeight(amount, unit) {
  const number = String(amount).replace(",", ".");
  const raw = String(unit).toLowerCase();
  if (/گرام|gram|^gm$|^g$/.test(raw)) return number + " g";
  if (/پاؤ|pao/.test(raw)) return number + " pao";
  return number + " kg";
}

function cleanWeight(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  return findWeight(text) || (/^\d+(?:[.,]\d+)?\s*(kg|g|pao)$/i.test(text) ? text.replace(",", ".") : "");
}

function buyerFrom(text) {
  const value = String(text || "").trim();
  if (!value) return "";
  if (detectQuestion(value) === "delivery" && !/ordering as|آرڈر\s*:/i.test(value)) return "";
  if (/دکان|دوکان|کاروبار|shop|business/i.test(value)) return "business";
  if (/گھر کے لیے|گھر کا آرڈر|^گھر$|^home$|a home|for (a )?home/i.test(value)) return "home";
  return "";
}

function findPhone(text) {
  const match = text.match(/(?:\+?92[\s-]?|0)?3\d{2}[\s-]?\d{7}/);
  return match ? match[0].replace(/\s+/g, " ").trim() : "";
}

function nameFromPhrase(text) {
  const match = text.match(/(?:میرا نام|mera naam|my name is)\s*[:ہے]*\s*([^\n,،.]{2,40})/i);
  return match ? match[1].trim() : "";
}

function labeled(text, names) {
  const match = String(text).match(new RegExp("(?:^|\\n)\\s*(?:" + names + ")\\s*[:：]\\s*(.+)", "i"));
  return match ? match[1].trim() : "";
}

function detectQuestion(text) {
  const value = String(text || "");
  if (/قیمت|price|rate|ریٹ|کتنے کا|کتنا دام/i.test(value)) return "price";
  if (/واپس|guarantee|money back|رقم واپس/i.test(value)) return "guarantee";
  if (/ڈلیوری|delivery|پہنچ|deliver/i.test(value)) return "delivery";
  if (/کیا کیا|کیا ملتا|menu|فہرست|what do you (have|sell)/i.test(value)) return "catalog";
  return null;
}

function isGreetingOnly(text) {
  return /^(?:السلام(?:\s*علیکم)?|سلام|salam|aoa|hi|hello|assalam(?:\s*o\s*alaikum)?)[.!\s۔]*$/i.test(text.trim());
}

function isNotifyOnly(text) {
  return /صرف اطلاع|اطلاع دے|notify me|tell me when|when it arrives|جب آئے/i.test(text);
}

function isPersonName(value) {
  const text = String(value || "").trim();
  if (text.length < 2 || text.length > 40) return false;
  if (/[\d@]/.test(text)) return false;
  if (detectQuestion(text)) return false;
  if (mapNamed(text).kind) return false;
  if (findWeight(text)) return false;
  return true;
}

function saleByName(value) {
  const named = mapNamed(value);
  return named.kind === "sale" ? SALE.find(function (item) { return item.name === named.name; }) : null;
}

function futureByName(value) {
  const named = mapNamed(value);
  if (named.kind !== "future") return null;
  return FUTURE.find(function (item) { return item.name === named.name; }) || { name: named.name, urdu: named.name };
}

function urduName(name) {
  const sale = SALE.find(function (item) { return item.name === name; });
  if (sale) return sale.urdu;
  const future = FUTURE.find(function (item) { return item.name === name; });
  if (future) return future.urdu;
  if (name === NOTIFY_LINE) return "آنے والی چیزیں";
  return name || "";
}

function unique(list) {
  return list.filter(function (line, index) { return line && list.indexOf(line) === index; });
}
