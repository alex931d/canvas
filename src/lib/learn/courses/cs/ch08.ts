import {
  chapter,
  chapterTest,
  choose,
  code,
  lesson,
  num,
  practice,
  program,
  quiz,
  read,
  test,
} from "../../types";
import { js, md } from "./md";

/** Chapter 8: regular expressions (Eloquent JavaScript's chapter 9). */
export const CH8 = chapter(
  "regexp",
  "Regular expressions",
  "A small language for describing patterns in text: character classes, repetition and groups, matching and extracting, replacing, and the flags that change how a pattern searches.",

  lesson(
    "patterns",
    "Writing patterns",
    "Build regular expressions from characters, classes, repetition and groups, and test strings against them.",
    read(
      "What a regular expression is",
      md`
A **regular expression** (regex, or regexp) describes a _pattern_ in text: "a date", "a word that starts with a capital", "three digits, a dash, four digits". Programs use them to check input, search text and pull pieces out of it.

The syntax is terse and takes some getting used to, but it's the same in almost every programming language, so it's well worth learning. In JavaScript, you write a regex between forward slashes:

~~~js
const re = /abc/;
console.log(re.test("xabcx")); // true
console.log(re.test("abxc")); // false
~~~

\`test\` asks whether the pattern occurs **anywhere** in the string. A pattern made only of ordinary characters matches exactly that sequence.

Some characters have special meanings, like \`+\`, \`?\`, \`*\`, \`.\`, \`(\` and \`[\`. To match one literally, put a backslash before it: \`/1\+1/\` matches the text "1+1". You can also build a regex from a string with \`new RegExp("abc")\`, which is useful when the pattern comes from data, like a name the user typed.
      `,
    ),
    read(
      "Character classes",
      md`
Square brackets match **any one** character from a set. \`/[0123456789]/\` matches any digit, and so does \`/[0-9]/\`, since a dash between two characters makes a range. A caret at the start inverts the set: \`/[^0-9]/\` matches any character that _isn't_ a digit.

Common sets have shortcuts:

- \`\d\`: any digit; \`\D\`: any non-digit;
- \`\w\`: a "word" character (letter, digit or underscore); \`\W\`: anything else;
- \`\s\`: whitespace (space, tab, newline); \`\S\`: anything else;
- \`.\`: any character except a newline.

So \`/\d\d-\d\d-\d\d\d\d/\` matches a date like "01-30-2003".

**Anchors** pin a match to a position instead of matching characters:

- \`^\` matches the **start** of the string, and the dollar sign matches the **end**, so \`/^\d+$/\` means "the whole string is digits";
- \`\b\` matches a **word boundary**, where a word character meets a non-word character. \`/\bcat\b/\` finds "cat" but not "concatenate".
      `,
    ),
    read(
      "Repetition and groups",
      md`
Put a **quantifier** after an element to say how often it may repeat:

- \`+\`: one or more times. \`/\d+/\` matches "7" and "2024".
- \`*\`: zero or more times.
- \`?\`: optional, zero or one time. \`/neighbou?r/\` matches both spellings.
- \`{n}\`: exactly n times; \`{2,4}\`: two to four times; \`{3,}\`: three or more.

So the date pattern becomes \`/\d{1,2}-\d{1,2}-\d{4}/\`.

Brackets make a **group**, which a quantifier treats as one element: \`/(ha)+/\` matches "ha", "haha", "hahaha". A vertical bar inside means **or**: \`/(cat|dog)s?/\` matches "cat", "dogs" and so on.

Quantifiers are **greedy**: they match as much as they can, then back off only if the rest of the pattern fails. Adding \`?\` makes one lazy (as little as possible): on \`"<a><b>"\`, \`/<.+>/\` matches the whole string, but \`/<.+?>/\` matches just \`"<a>"\`.

Letters after the closing slash are **flags**: \`i\` ignores case (\`/hello/i\` matches "HELLO"), \`g\` finds every match instead of the first, and \`u\` enables full Unicode handling.
      `,
    ),
    code(
      "Pattern playground",
      md`
Each line tests a pattern. Change the strings and patterns and see what matches.
      `,
      js`console.log(/\d+/.test("room 101"), /^\d+$/.test("room 101"));
console.log(/\bcat\b/.test("concatenate"), /\bcat\b/.test("the cat sat"));
console.log(/colou?r/.test("color"), /colou?r/.test("colour"));
console.log(/^(ha)+!?$/i.test("HaHaHa!"));
console.log(/^\d{1,2}-\d{1,2}-\d{4}$/.test("1-30-2003"));
console.log(/^[A-Z][a-z]+$/.test("Ada"), /^[A-Z][a-z]+$/.test("ada"));

const name = "Dea+hl[]rd";
const safe = name.replace(/[\\[.+*?(){|^$]/g, "\\$&");
console.log(new RegExp(safe).test("user " + name));`,
      md`
Write a pattern that matches a UK-style time like "09:45" or "23:05" (two digits, a colon, two digits) and test it.
      `,
    ),
    practice(
      choose(
        md`
Which strings does \`/^\d{3}$/\` match?
        `,
        [
          md`
only strings of exactly three digits
          `,
          md`
any string containing three digits
          `,
          md`
strings of three or more digits
          `,
        ],
        0,
        md`
\`^\` and the end anchor cover the whole string.
        `,
      ),
      choose(
        md`
What does \`/a.c/\` match?
        `,
        [
          md`
"abc", "a c" and "a7c"
          `,
          md`
only "a.c"
          `,
          md`
"ac"
          `,
        ],
        0,
        md`
\`.\` is any one character; use \`\.\` for a literal dot.
        `,
      ),
      program(
        md`
Set \`hexColor\` to a regex that matches a whole string like \`"#ff8800"\` or \`"#A1B2C3"\`: a \`#\` and then exactly six hex digits (0–9, a–f in either case).
        `,
        js`const hexColor = /#/;`,
        [
          test('"#ff8800" matches', 'hexColor.test("#ff8800")'),
          test('"#A1B2C3" matches', 'hexColor.test("#A1B2C3")'),
          test(
            '"#ff880" and "ff8800" don\'t',
            '!hexColor.test("#ff880") && !hexColor.test("ff8800") && !hexColor.test("#ff88001")',
          ),
        ],
        js`const hexColor = /^#[0-9a-f]{6}$/i;`,
        md`
A class with a quantifier, anchored, with the \`i\` flag.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`\s\` match?
        `,
        [
          md`
a whitespace character
          `,
          md`
the letter s
          `,
          md`
any string
          `,
        ],
        0,
        md`
Space, tab or newline.
        `,
      ),
      choose(
        md`
What does \`/[^aeiou]/\` match?
        `,
        [
          md`
any one character that isn't a lowercase vowel
          `,
          md`
a vowel at the start of the string
          `,
          md`
the text "aeiou"
          `,
        ],
        0,
        md`
A caret inside brackets inverts the set.
        `,
      ),
      choose(
        md`
Which pattern matches "go", "goo" and "gooo" but not "g"?
        `,
        [
          md`
\`/go+/\`
          `,
          md`
\`/go*/\`
          `,
          md`
\`/go?/\`
          `,
        ],
        0,
        md`
\`+\` needs at least one.
        `,
      ),
      choose(
        md`
What does the \`i\` flag do?
        `,
        [
          md`
ignores upper and lower case
          `,
          md`
finds every match
          `,
          md`
ignores whitespace
          `,
        ],
        0,
        md`
Case-insensitive.
        `,
      ),
      choose(
        md`
On \`"<p>hi</p>"\`, what does \`/<.+>/\` match?
        `,
        [
          md`
the whole string
          `,
          md`
just \`"<p>"\`
          `,
          md`
nothing
          `,
        ],
        0,
        md`
Greedy: \`.+\` takes as much as it can.
        `,
      ),
      program(
        md`
Set \`isUsername\` to a regex for a whole string of 3 to 16 characters, each a lowercase letter, digit or underscore, that **starts with a letter**.
        `,
        js`const isUsername = /./;`,
        [
          test("ada_99 is fine", 'isUsername.test("ada_99")'),
          test(
            "too short, uppercase, or starting with a digit fail",
            '!isUsername.test("ab") && !isUsername.test("Ada") && !isUsername.test("9lives")',
          ),
          test("17 characters fails", '!isUsername.test("a".repeat(17))'),
        ],
        js`const isUsername = /^[a-z][a-z0-9_]{2,15}$/;`,
        md`
One letter, then 2 to 15 more allowed characters.
        `,
      ),
    ),
  ),

  lesson(
    "matching-and-replacing",
    "Matching, extracting and replacing",
    "Pull data out of text with exec and match groups, loop over every match, and rewrite text with replace.",
    read(
      "Matches and groups",
      md`
\`test\` only says yes or no. To find out _what_ matched, use \`exec\` on the regex (or \`match\` on the string). It returns \`null\` when there's no match, and otherwise an array-like object: element 0 is the whole match, and \`index\` is where it starts.

~~~js
const m = /\d+/.exec("one two 100");
console.log(m[0], m.index); // 100 8
~~~

Groups in brackets also **capture** what they matched, as elements 1, 2 and so on, in the order their opening brackets appear:

~~~js
const date = /(\d{1,2})-(\d{1,2})-(\d{4})/.exec("born 30-1-2003");
const [, day, month, year] = date;
console.log(day, month, year); // 30 1 2003
~~~

Note the captured pieces are **strings**: use \`Number(year)\` to do arithmetic. A group that didn't take part in the match (an optional one, say) gives \`undefined\`.

For readability, you can **name** groups with \`(?<name>…)\` and read them from \`groups\`: \`/(?<year>\d{4})/.exec(text).groups.year\`. A group that's only there for a quantifier or \`|\`, and doesn't need capturing, can be written \`(?:…)\`.
      `,
    ),
    read(
      "Every match",
      md`
By default a regex finds only the **first** match. To get them all, use the \`g\` flag.

With \`g\`, \`string.match(regex)\` returns an array of all the whole matches (without groups):

~~~js
"a1 b22 c333".match(/\d+/g); // ["1", "22", "333"]
~~~

When you need the groups for every match, \`matchAll\` gives an iterator of full match objects, perfect for \`for … of\`:

~~~js
const text = "x=1, y=22, z=333";
for (const m of text.matchAll(/(\w)=(\d+)/g)) {
  console.log(m[1], "is", Number(m[2]));
}
~~~

A common use is parsing simple text formats line by line. For example, an INI-style settings file has \`key=value\` lines and \`[section]\` headers. Split the file into lines, test each line against a pattern for each kind of line, and use the groups to build an object. Patterns like \`/^\s*(;.*)?$/\` (a blank line or a comment) let you skip lines you don't care about.
      `,
    ),
    read(
      "replace",
      md`
Strings have a \`replace\` method. With a regex, it replaces the first match, or every match with the \`g\` flag (\`replaceAll\` does the same and insists on \`g\`):

~~~js
"Borobudur".replace(/[ou]/g, "a"); // "Barabadar"
~~~

The replacement string can refer to captured groups as dollar-one, dollar-two and so on, written \`$1\`, \`$2\`. This swaps "Last, First" to "First Last":

~~~js
"Liskov, Barbara".replace(/(\w+), (\w+)/, "$2 $1"); // "Barbara Liskov"
~~~

Even more powerful, the replacement can be a **function**. It's called for each match with the whole match and the groups as arguments, and whatever it returns is used:

~~~js
const stock = "1 lemon, 2 cabbages, and 101 eggs";
stock.replace(/(\d+) (\w+)/g, (all, amount, unit) => {
  const left = Number(amount) - 1;
  return \`\${left === 0 ? "no" : left} \${unit}\`;
});
// "no lemon, 1 cabbages, and 100 eggs"
~~~

Regexes are powerful, but a 200-character pattern is very hard to read or fix. For complicated formats (HTML, programming languages, email addresses in full), a real parser is better.
      `,
    ),
    code(
      "Extracting and replacing",
      md`
Parse a little settings file, then rewrite some text. Run it and try your own lines.
      `,
      js`const ini = \`
; a comment
name=Vasilis
[address]
city=Tessaloniki
\`;
const settings = {};
let section = settings;
for (const line of ini.split("\n")) {
  let m;
  if ((m = /^(\w+)=(.*)$/.exec(line))) {
    section[m[1]] = m[2];
  } else if ((m = /^\[(.*)\]$/.exec(line))) {
    section = settings[m[1]] = {};
  } else if (!/^\s*(;.*)?$/.test(line)) {
    throw new Error("Line '" + line + "' is not valid.");
  }
}
console.log(settings);

console.log("Liskov, Barbara\nHopper, Grace".replace(/(\w+), (\w+)/g, "$2 $1"));
console.log("the cia and fbi".replace(/\b(fbi|cia)\b/g, (s) => s.toUpperCase()));
const dates = "2024-03-15 and 1999-12-31";
for (const m of dates.matchAll(/(?<y>\d{4})-(?<mo>\d{2})-(?<d>\d{2})/g)) {
  console.log(\`\${m.groups.d}/\${m.groups.mo}/\${m.groups.y}\`);
}`,
      md`
Add a line \`age=36\` to the file, and make the parser store numbers as numbers.
      `,
    ),
    practice(
      choose(
        md`
What does \`/(\d+)-(\d+)/.exec("10-20")[2]\` give?
        `,
        [
          md`
\`"20"\`
          `,
          md`
\`20\`
          `,
          md`
\`"10-20"\`
          `,
        ],
        0,
        md`
Group 2, as a string.
        `,
      ),
      choose(
        md`
What is \`"aaa".replace(/a/, "b")\`?
        `,
        [
          md`
\`"baa"\`
          `,
          md`
\`"bbb"\`
          `,
          md`
\`"aab"\`
          `,
        ],
        0,
        md`
Without \`g\`, only the first match.
        `,
      ),
      program(
        md`
Write \`findNumbers(text)\` that returns an array of all the whole numbers in \`text\`, as **numbers**: \`"3 cats, 12 dogs"\` gives \`[3, 12]\`.
        `,
        js`function findNumbers(text) {
  return [];
}`,
        [
          test(
            "finds 3 and 12",
            'same(findNumbers("3 cats, 12 dogs"), [3, 12])',
          ),
          test("no numbers gives []", 'same(findNumbers("none here"), [])'),
        ],
        js`function findNumbers(text) {
  return (text.match(/\d+/g) ?? []).map(Number);
}`,
        md`
\`match\` with \`g\` gives \`null\` when nothing matches, so default to \`[]\`.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`exec\` return when nothing matches?
        `,
        [
          md`
\`null\`
          `,
          md`
\`[]\`
          `,
          md`
\`-1\`
          `,
        ],
        0,
        md`
Check for it before reading groups.
        `,
      ),
      choose(
        md`
What does \`"a-b-c".replace(/-/g, "+")\` give?
        `,
        [
          md`
\`"a+b+c"\`
          `,
          md`
\`"a+b-c"\`
          `,
          md`
\`"abc"\`
          `,
        ],
        0,
        md`
\`g\` replaces every dash.
        `,
      ),
      choose(
        md`
In a replacement string, what does \`$1\` mean?
        `,
        [
          md`
the text the first group captured
          `,
          md`
a literal dollar and 1
          `,
          md`
the first match
          `,
        ],
        0,
        md`
Groups are numbered from 1.
        `,
      ),
      choose(
        md`
Which gives every match _with_ its groups?
        `,
        [
          md`
\`text.matchAll(re)\` with the \`g\` flag
          `,
          md`
\`text.match(re)\` with the \`g\` flag
          `,
          md`
\`re.test(text)\`
          `,
        ],
        0,
        md`
\`match\` with \`g\` returns only the whole matches.
        `,
      ),
      program(
        md`
Write \`singleToDouble(text)\` that turns single quotes used as quotation marks into double quotes but keeps apostrophes inside words: \`"'I'm the cook,' he said"\` becomes \`'"I'm the cook," he said'\`.
        `,
        js`function singleToDouble(text) {
  return text.replace(/'/g, '"');
}`,
        [
          test(
            "keeps the apostrophe in I'm",
            "singleToDouble(\"'I'm the cook,' he said\") === '\"I\\'m the cook,\" he said'",
          ),
          test(
            "plain words are untouched",
            'singleToDouble("it\'s fine") === "it\'s fine"',
          ),
        ],
        js`function singleToDouble(text) {
  return text.replace(/(^|\W)'|'(\W|$)/g, '$1"$2');
}`,
        md`
A quote is a quotation mark when it's next to a non-word character or an end of the string; keep those neighbours with \`$1\` and \`$2\`.
        `,
      ),
    ),
  ),

  chapterTest(
    "regexp-test",
    "Chapter 8 test",
    md`
This test covers the chapter: character classes and shortcuts, anchors and word boundaries, quantifiers and groups, flags, \`test\`, \`exec\`, \`match\`, \`matchAll\`, and \`replace\` with groups and functions.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    choose(
      md`
Which matches a whole string of one or more letters?
      `,
      [
        md`
\`/^[a-zA-Z]+$/\`
        `,
        md`
\`/[a-zA-Z]+/\`
        `,
        md`
\`/^[a-zA-Z]*$/\`
        `,
      ],
      0,
      md`
Anchored, and \`+\` needs at least one.
      `,
    ),
    choose(
      md`
What does \`\b\` match?
      `,
      [
        md`
a word boundary
        `,
        md`
a backspace or the letter b
        `,
        md`
a blank line
        `,
      ],
      0,
      md`
A position between word and non-word characters.
      `,
    ),
    choose(
      md`
What does \`/(na)+ batman/i\` match?
      `,
      [
        md`
"Nanana Batman"
        `,
        md`
"na batmen"
        `,
        md`
"batman"
        `,
      ],
      0,
      md`
One or more "na", ignoring case.
      `,
    ),
    num(
      md`
What is \`"a1b22c333".match(/\d+/g).length\`?
      `,
      3,
      md`
"1", "22" and "333".
      `,
    ),
    choose(
      md`
What is \`/(\d+)/.exec("abc")\`?
      `,
      [
        md`
\`null\`
        `,
        md`
\`[]\`
        `,
        md`
\`""\`
        `,
      ],
      0,
      md`
No match.
      `,
    ),
    choose(
      md`
What is \`"2024-07-01".replace(/(\d+)-(\d+)-(\d+)/, "$3.$2.$1")\`?
      `,
      [
        md`
\`"01.07.2024"\`
        `,
        md`
\`"2024.07.01"\`
        `,
        md`
\`"$3.$2.$1"\`
        `,
      ],
      0,
      md`
Groups reordered.
      `,
    ),
    choose(
      md`
On \`"<b>x</b>"\`, what does \`/<.+?>/\` match first?
      `,
      [
        md`
\`"<b>"\`
        `,
        md`
the whole string
        `,
        md`
\`"x"\`
        `,
      ],
      0,
      md`
Lazy: as little as possible.
      `,
    ),
    choose(
      md`
Which writes a group that doesn't capture?
      `,
      [
        md`
\`(?:…)\`
        `,
        md`
\`(?<…>)\`
        `,
        md`
\`[…]\`
        `,
      ],
      0,
      md`
\`(?<name>…)\` names a capturing group.
      `,
    ),
    program(
      md`
Write \`parseTime(text)\` that finds a time like \`"14:05"\` in \`text\` and returns \`{ hours, minutes }\` as numbers, or \`null\` if there's no time.
      `,
      js`function parseTime(text) {
  return null;
}`,
      [
        test(
          '"meet at 14:05 today"',
          'same(parseTime("meet at 14:05 today"), { hours: 14, minutes: 5 })',
        ),
        test(
          '"9:30" works too',
          'same(parseTime("9:30"), { hours: 9, minutes: 30 })',
        ),
        test("no time gives null", 'parseTime("no time") === null'),
      ],
      js`function parseTime(text) {
  const m = /(\d{1,2}):(\d{2})/.exec(text);
  if (!m) return null;
  return { hours: Number(m[1]), minutes: Number(m[2]) };
}`,
      md`
Two groups, then convert them to numbers.
      `,
    ),
    program(
      md`
Write \`camelToKebab(name)\` that turns \`"backgroundColor"\` into \`"background-color"\` using \`replace\` with a function.
      `,
      js`function camelToKebab(name) {
  return name;
}`,
      [
        test(
          '"backgroundColor"',
          'camelToKebab("backgroundColor") === "background-color"',
        ),
        test(
          '"borderTopWidth"',
          'camelToKebab("borderTopWidth") === "border-top-width"',
        ),
        test('"color" is unchanged', 'camelToKebab("color") === "color"'),
      ],
      js`function camelToKebab(name) {
  return name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}`,
      md`
Each capital becomes a dash and its lowercase.
      `,
    ),
  ),
);
