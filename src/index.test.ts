import { describe, expect, it } from "vitest";
import formson, { toJSON } from "./index";

const form = (...entries: [string, string | Blob][]): FormData => {
  const formData = new FormData();
  for (const [key, value] of entries) formData.append(key, value);
  return formData;
};

const asArray = (value: unknown): unknown[] => {
  if (!Array.isArray(value)) throw new Error(`Expected an array: ${value}`);
  return value;
};

describe("toJSON", () => {
  describe("plain fields", () => {
    it("converts plain fields", () => {
      expect(toJSON(form(["firstName", "John"], ["lastName", "Doe"]))).toEqual({
        firstName: "John",
        lastName: "Doe",
      });
    });

    it("returns an empty object for an empty form", () => {
      expect(toJSON(new FormData())).toEqual({});
    });

    it("preserves empty strings", () => {
      expect(toJSON(form(["note", ""]))).toEqual({ note: "" });
    });

    it("preserves whitespace in keys", () => {
      expect(toJSON(form([" spaced key ", "x"]))).toEqual({
        " spaced key ": "x",
      });
    });

    it.each(["toString", "valueOf", "hasOwnProperty"])(
      "preserves a field named %s without inherited values",
      (name) => {
        const formData = form([name, "first"]);
        expect(toJSON(formData)).toEqual({ [name]: "first" });
        formData.append(name, "second");
        expect(toJSON(formData)).toEqual({ [name]: ["first", "second"] });
      },
    );
  });

  describe("dot notation", () => {
    it("nests dot-separated fields", () => {
      expect(
        toJSON(form(["person.firstName", "John"], ["person.lastName", "Doe"])),
      ).toEqual({
        person: { firstName: "John", lastName: "Doe" },
      });
    });

    it("nests multiple dot-separated levels", () => {
      expect(
        toJSON(
          form(["person.name.first", "John"], ["person.name.last", "Doe"]),
        ),
      ).toEqual({
        person: { name: { first: "John", last: "Doe" } },
      });
    });

    it("collapses consecutive dots", () => {
      expect(toJSON(form(["a..b", "x"]))).toEqual({ a: { b: "x" } });
    });

    it("ignores a trailing dot", () => {
      expect(toJSON(form(["a.", "x"]))).toEqual({ a: "x" });
    });

    it("drops a dot-only key", () => {
      expect(toJSON(form([".", "x"]))).toEqual({});
    });
  });

  describe("square bracket notation", () => {
    it("collects indexed fields into arrays", () => {
      expect(
        toJSON(form(["persons[0]", "John"], ["persons[1]", "Jane"])),
      ).toEqual({ persons: ["John", "Jane"] });
    });

    it("nests indexed arrays", () => {
      expect(
        toJSON(form(["matrix[0][0]", "A"], ["matrix[0][1]", "B"])),
      ).toEqual({ matrix: [["A", "B"]] });
    });

    it("collects fields with empty brackets into an array", () => {
      expect(toJSON(form(["items[]", "a"], ["items[]", "b"]))).toEqual({
        items: ["a", "b"],
      });
    });

    it("fills skipped array indices with undefined", () => {
      expect(
        toJSON(
          form(["numbers[0]", "A"], ["numbers[2]", "B"], ["numbers[5]", "C"]),
        ),
      ).toEqual({
        numbers: ["A", undefined, "B", undefined, undefined, "C"],
      });
    });

    it("accepts the largest supported array index", () => {
      const items = asArray(toJSON(form(["items[10000]", "x"])).items);
      expect(items).toHaveLength(10001);
      expect(items[10000]).toBe("x");
    });

    it("keeps indices above the array limit as object keys", () => {
      expect(toJSON(form(["items[10001]", "x"]))).toEqual({
        items: { "10001": "x" },
      });
    });

    it("keeps negative indices as object keys", () => {
      expect(toJSON(form(["items[-1]", "x"]))).toEqual({
        items: { "-1": "x" },
      });
    });

    it("keeps fractional indices as object keys", () => {
      expect(toJSON(form(["items[1.5]", "x"]))).toEqual({
        items: { "1.5": "x" },
      });
    });

    it("keeps a top-level index as an object key", () => {
      expect(toJSON(form(["[0]", "x"]))).toEqual({ "0": "x" });
    });

    it("preserves dots inside bracket keys", () => {
      expect(toJSON(form(["items[a.b]", "x"]))).toEqual({
        items: { "a.b": "x" },
      });
    });
  });

  describe("mixed notation", () => {
    it("combines object paths with array indices", () => {
      expect(
        toJSON(
          form(
            ["user.info.name", "John Doe"],
            ["user.info.skills[0]", "JavaScript"],
            ["user.info.skills[1]", "TypeScript"],
          ),
        ),
      ).toEqual({
        user: {
          info: { name: "John Doe", skills: ["JavaScript", "TypeScript"] },
        },
      });
    });

    it("collects object fields inside arrays", () => {
      expect(
        toJSON(
          form(
            ["projects[0].name", "Project A"],
            ["projects[0].status", "In Progress"],
            ["projects[1].name", "Project B"],
            ["projects[1].status", "Completed"],
          ),
        ),
      ).toEqual({
        projects: [
          { name: "Project A", status: "In Progress" },
          { name: "Project B", status: "Completed" },
        ],
      });
    });

    it("preserves nested objects and arrays", () => {
      expect(
        toJSON(
          form(
            ["user.name", "John Doe"],
            ["user.skills[0]", "JavaScript"],
            ["user.skills[1]", "TypeScript"],
            ["user.address.street", "123 Main St"],
            ["user.address.city", "Anytown"],
            ["user.projects[0].name", "Project A"],
            ["user.projects[0].tasks[0]", "Task 1"],
            ["user.projects[0].tasks[1]", "Task 2"],
            ["user.projects[1].name", "Project B"],
            ["user.projects[1].tasks[0]", "Task 3"],
          ),
        ),
      ).toEqual({
        user: {
          name: "John Doe",
          skills: ["JavaScript", "TypeScript"],
          address: { street: "123 Main St", city: "Anytown" },
          projects: [
            { name: "Project A", tasks: ["Task 1", "Task 2"] },
            { name: "Project B", tasks: ["Task 3"] },
          ],
        },
      });
    });
  });

  describe("repeated fields", () => {
    it("collects repeated fields into an array", () => {
      expect(
        toJSON(form(["tag", "first"], ["tag", "second"], ["tag", "third"])),
      ).toEqual({ tag: ["first", "second", "third"] });
    });

    it("collects repeated nested fields into an array", () => {
      expect(
        toJSON(form(["person.tags", "first"], ["person.tags", "second"])),
      ).toEqual({
        person: { tags: ["first", "second"] },
      });
    });

    it("replaces a scalar with a nested object", () => {
      expect(toJSON(form(["user", "John"], ["user.age", "30"]))).toEqual({
        user: { age: "30" },
      });
    });

    it("replaces a nested object with a scalar", () => {
      expect(toJSON(form(["user.age", "30"], ["user", "John"]))).toEqual({
        user: "John",
      });
    });
  });

  describe("files", () => {
    const a = new File(["a"], "a.txt", { type: "text/plain" });
    const b = new File(["b"], "b.txt", { type: "text/plain" });

    it("preserves file values", () => {
      expect(toJSON(form(["upload", a])).upload).toBe(a);
    });

    it("collects repeated file values into an array", () => {
      const [first, second, ...rest] = asArray(
        toJSON(form(["uploads", a], ["uploads", b])).uploads,
      );
      expect(first).toBe(a);
      expect(second).toBe(b);
      expect(rest).toEqual([]);
    });

    it("preserves file values in indexed arrays", () => {
      const [first, second, ...rest] = asArray(
        toJSON(form(["attachments[0]", a], ["attachments[1]", b])).attachments,
      );
      expect(first).toBe(a);
      expect(second).toBe(b);
      expect(rest).toEqual([]);
    });
  });

  describe("unsafe keys", () => {
    it("ignores prototype-pollution keys", () => {
      const json = toJSON(
        form(
          ["__proto__.polluted", "yes"],
          ["constructor.prototype.polluted", "yes"],
          ["a.__proto__.polluted", "yes"],
          ["safe", "ok"],
        ),
      );
      expect(json).toEqual({ safe: "ok" });
      expect(
        Object.getOwnPropertyDescriptor(Object.prototype, "polluted"),
      ).toBeUndefined();
    });
  });
});

describe("default export", () => {
  it("exposes toJSON for consumers that import the module as one value", () => {
    expect(formson.toJSON(form(["a.b", "x"]))).toEqual({ a: { b: "x" } });
  });
});
