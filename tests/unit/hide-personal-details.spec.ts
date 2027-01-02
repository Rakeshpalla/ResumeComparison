import { test, expect } from "@playwright/test";
import { hidePersonalDetails as hide } from "../../src/lib/hidePersonalDetails";
import { verificationCode } from "../../src/lib/metadata";

const resume = (name: string, email: string) => `${name}
Senior Product Manager | ${email} | +44 20 7946 0958
Date of birth: 1 May 1990 | Gender: Female
12 High Street, Leeds
linkedin.com/in/someone

Experience
Northwind, 2019 - 2025. Led a team of 6 engineers. Java, Spring, Node.js and ASP.NET.
${name.split(" ")[0]} raised completion from 71% to 79% with 1 500 000 users.`;

test("two resumes that differ only by name and contact details look the same to the AI", () => {
  const first = hide(resume("Emily Walsh", "emily.walsh@example.com"), "Emily_Walsh.pdf");
  for (const [name, email, file] of [
    ["Lakisha Washington", "lw@example.com", "cv.pdf"],
    ["MOHAMMED AL-FARSI", "mo@example.org", "resume-final.docx"],
    ["Wei Li", "weili@example.com", "WeiLi.pdf"],
    ["José Núñez García", "jose@example.com", "Jose.pdf"]
  ]) {
    expect(hide(resume(name, email), file)).toBe(first);
  }
  expect(first).not.toMatch(/Emily|Walsh|example\.com|7946|1990|Female|High Street|linkedin/);
});

test("work history, skills, dates and numbers are left alone", () => {
  const text = `Senior Java Developer
Java Spring
Worked at Acme 12.2019 - 03.2021 and 2015 - 2018.
Saved $1 200 000 000 across 4 markets. Managed 5 years of drive systems. Language: Java. Page: 2`;
  expect(hide(text, "Senior_Java_Developer.pdf")).toBe(text);
  expect(hide("May Chen\nAcme, May 2020 to June 2021. May led sales.", "May_Chen.pdf")).toBe("[name]\nAcme, May 2020 to June 2021. [name] led sales.");
});

test("finds names in other layouts", () => {
  expect(hide("Curriculum Vitae\nName: priya raman\nNurse. Priya ran a ward.", "cv.pdf")).toBe("Curriculum Vitae\nName: [name]\nNurse. [name] ran a ward.");
  expect(hide("john smith\nplumber", "john-smith.pdf")).toBe("[name]\nplumber");
  expect(hide("RESUME\nDr. Ana B. Costa, MD\nCosta led trials.", "x.pdf")).toBe("RESUME\nDr. [name], MD\n[name] led trials.");
  expect(hide("王小明 李\n工程师", "x.pdf")).toContain("[name]");
});

test("only a real Google verification code is put on the page", () => {
  const code = "a".repeat(43);
  expect(verificationCode(code)).toBe(code);
  expect(verificationCode(`<meta name="google-site-verification" content="${code}" />`)).toBe(code);
  expect(verificationCode('<meta name="google-site-verification" content="AbCdEfGh1234567890..." />')).toBeUndefined();
  expect(verificationCode(undefined)).toBeUndefined();
});
