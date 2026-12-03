import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES, fillTemplate } from "@/lib/templates";
import { upiLink } from "@/lib/upi";
import { waLink } from "@/lib/whatsapp";

describe("upiLink", () => {
  it("builds a standard upi:// link with the exact amount", () => {
    expect(upiLink({ upiId: "dream@ybl", payeeName: "Dream Library", amountPaise: 60000, note: "Fees Rahul" })).toBe(
      "upi://pay?pa=dream@ybl&pn=Dream%20Library&am=600.00&cu=INR&tn=Fees%20Rahul",
    );
  });

  it("keeps paise", () => {
    expect(upiLink({ upiId: "a.b@okaxis", payeeName: "X", amountPaise: 9950 })).toContain("am=99.50");
  });

  it("refuses a bad UPI ID or amount", () => {
    expect(() => upiLink({ upiId: "not-an-id", payeeName: "X", amountPaise: 100 })).toThrow();
    expect(() => upiLink({ upiId: "a@ybl", payeeName: "X", amountPaise: 0 })).toThrow();
  });
});

describe("waLink and templates", () => {
  it("opens a chat with the number and the message typed in, Hindi included", () => {
    const text = fillTemplate("Namaste {name} ji, fees {amount} baaki hai. {upi_link}", {
      name: "राहुल",
      amount: "₹600",
      upi_link: "https://x.app/p/abc",
    });
    const link = waLink("+919876543210", text);
    expect(link.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1])).toBe("Namaste राहुल ji, fees ₹600 baaki hai. https://x.app/p/abc");
  });

  it("leaves no raw {variables} when one is missing", () => {
    expect(fillTemplate("Seat {seat}, till {end_date}.", { seat: "A1" })).toBe("Seat A1, till.");
  });

  it("every default message keeps the pay link separate, so WhatsApp opens the right address", () => {
    const link = "https://libraryos.app/p/8480f4b655ef77194bab3426";
    for (const t of DEFAULT_TEMPLATES) {
      const text = fillTemplate(t.body, { name: "A", amount: "₹600", due_date: "1 Dec", end_date: "1 Jan", seat: "A1", library: "L", upi_link: link });
      if (!t.body.includes("{upi_link}")) continue;
      // What WhatsApp would treat as the link: everything up to the next space.
      const found = text.slice(text.indexOf(link)).split(/\s/)[0].replace(/[.,!?]+$/, "");
      expect(found, `${t.key}/${t.locale}: ${text}`).toBe(link);
    }
  });

  it("a message with no pay link doesn't end on a dangling colon", () => {
    expect(fillTemplate("Seat rakhne ke liye {amount} jama karein: {upi_link}", { amount: "₹600" })).toBe("Seat rakhne ke liye ₹600 jama karein.");
    expect(fillTemplate("UPI se bharne ke liye: {upi_link} — Dhanyavaad.", {})).toBe("UPI se bharne ke liye — Dhanyavaad.");
  });
});
