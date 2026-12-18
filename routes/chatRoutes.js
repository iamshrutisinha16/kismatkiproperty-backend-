const express = require("express");
const Properties = require("../models/Properties");

const router = express.Router();

const fallbackReply = (message, properties) => {
  const text = String(message || "").toLowerCase();
  const propertyCount = properties.length;

  if (/hello|hi\b|hey|namaste|namaskar/.test(text)) {
    return "Namaste! Main Kismat Ki Property ka AI assistant hoon. Aap buy, rent, commercial, new launch ya property exchange ke baare me pooch sakte hain.";
  }

  if (/rent|rental|kiraye|kiraya/.test(text)) {
    const rentProperties = properties.filter((item) => item.type === "Rent");
    if (rentProperties.length) {
      const names = rentProperties.slice(0, 3).map((item) =>
        `${item.title || "Property"} (${item.location || "Location on request"})`
      );
      return `Available rental options: ${names.join(", ")}. Exact budget, city aur requirement bhejiye, main relevant options dikhaunga.`;
    }
    return "Rent ke liye city aur expected budget batayiye. Aap exact requirement ke saath team se call/WhatsApp bhi kar sakte hain.";
  }

  if (/exchange|swap|sell|sell property|bech|exchange kar/.test(text)) {
    return "Property exchange ke liye property city, property type, approximate size, current ownership aur aap kis city me jaana chahte hain—ye details share karein. Hamari team eligibility aur possible matches verify karegi.";
  }

  if (/commercial|office|shop|shop|warehouse/.test(text)) {
    const commercialProperties = properties.filter((item) =>
      ["Commercial", "Projects"].includes(item.type)
    );
    if (commercialProperties.length) {
      const names = commercialProperties.slice(0, 3).map((item) =>
        `${item.title || "Property"} (${item.location || "Location on request"})`
      );
      return `Commercial options: ${names.join(", ")}. City, budget aur office/shop/warehouse requirement batayiye.`;
    }
    return "Commercial requirement ke liye city, office/shop/warehouse type aur budget batayiye.";
  }

  if (/location|city|where|kahan|property|properties|buy|purchase|khareed/.test(text)) {
    if (propertyCount) {
      const locations = [...new Set(properties.map((item) => item.location).filter(Boolean))].slice(0, 8);
      const locationText = locations.length ? `Available locations me ${locations.join(", ")} shamil hain.` : "";
      return `Abhi ${propertyCount} property listing available hain. ${locationText} City, budget aur bedrooms batayiye, main suitable options filter karunga.`;
    }
    return "Aap preferred city, budget, property type aur bedrooms batayiye. Hamari latest listings ke hisaab se suitable options suggest karunga.";
  }

  if (/contact|phone|call|number|team|baat|whatsapp/.test(text)) {
    return "Hamari team se baat karne ke liye call +91 85950 76589 ya WhatsApp use kar sakte hain. Aap apna 10-digit mobile number bhi share kar sakte hain.";
  }

  return "Main aapki property search me help kar sakta hoon. Kripya city, buy/rent, budget aur bedrooms bataiye. Jaise: 'Delhi me 3 BHK buy karni hai under 1 crore'.";
};

router.post("/chat", async (req, res) => {
  const message = String(req.body.message || "").trim();
  const history = Array.isArray(req.body.history) ? req.body.history.slice(-8) : [];

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }
  if (message.length > 1000) {
    return res.status(400).json({ error: "Message is too long" });
  }

  try {
    const properties = await Properties.find({})
      .select("title location bedrooms price area tag type")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.json({ reply: fallbackReply(message, properties), mode: "local" });
    }

    const listingContext = properties.map((item) => ({
      title: item.title,
      location: item.location,
      type: item.type,
      bedrooms: item.bedrooms,
      price: item.price,
      area: item.area,
      tag: item.tag,
    }));

    const apiUrl = process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "You are the AI property assistant for Kismat Ki Property, India. Answer in Hindi or English based on the user's language. Use only the provided listing data and do not invent availability or prices. Ask for city, budget, type and BHK when needed. Mention that final details must be confirmed by the team.",
          },
          {
            role: "system",
            content: `Current property listings: ${JSON.stringify(listingContext)}`,
          },
          ...history
            .filter((item) => item && ["user", "assistant"].includes(item.role))
            .map((item) => ({
              role: item.role,
              content: String(item.content || "").slice(0, 1000),
            })),
          { role: "user", content: message },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI provider error:", response.status, errorText);
      return res.json({ reply: fallbackReply(message, properties), mode: "fallback" });
    }

    const data = await response.json();
    const reply =
      data?.choices?.[0]?.message?.content ||
      fallbackReply(message, properties);

    return res.json({ reply, mode: "ai" });
  } catch (error) {
    console.error("Chat route error:", error);
    return res.status(500).json({
      error: "Unable to process your message",
    });
  }
});

module.exports = router;
