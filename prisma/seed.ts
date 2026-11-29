import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Cleaning existing database...");
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.bill.deleteMany();
  await prisma.session.deleteMany();
  await prisma.portionVariant.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.category.deleteMany();
  await prisma.table.deleteMany();
  await prisma.restaurant.deleteMany();

  console.log("🏛️ Creating Restaurant & Tables...");
  const restaurant = await prisma.restaurant.create({
    data: {
      name: "The Spice Harbor & Coastal Grill",
      legalEntityName: "Spice Harbor Hospitality Pvt. Ltd.",
      tagline: "Authentic Coastal, Punjabi, Tandoor & Asian Delicacies",
      foodType: "VEG_NON_VEG", // Provision for restaurant type: "VEG_NON_VEG", "PURE_VEG", "PURE_NON_VEG"
      address: "Harbor Bay Promenade, Marine Drive, Mumbai - 400020",
      gstin: "27AAACG0123M1Z2",
      fssaiLicense: "11521019000123",
      upiVpa: "spiceharbor@icici",
      upiPayeeName: "The Spice Harbor",
      gstRatePercent: 5.0,
      currency: "INR",
    },
  });

  // Create 10 dining tables
  const tables = [
    { tableNumber: "T-01", capacity: 2, qrSecretKey: "secret-table-01" },
    { tableNumber: "T-02", capacity: 4, qrSecretKey: "secret-table-02" },
    { tableNumber: "T-03", capacity: 4, qrSecretKey: "secret-table-03" },
    { tableNumber: "T-04", capacity: 6, qrSecretKey: "secret-table-04" },
    { tableNumber: "T-05", capacity: 2, qrSecretKey: "secret-table-05" },
    { tableNumber: "T-06", capacity: 4, qrSecretKey: "secret-table-06" },
    { tableNumber: "T-07", capacity: 8, qrSecretKey: "secret-table-07" },
    { tableNumber: "T-08", capacity: 4, qrSecretKey: "secret-table-08" },
    { tableNumber: "T-09", capacity: 2, qrSecretKey: "secret-table-09" },
    { tableNumber: "T-10", capacity: 6, qrSecretKey: "secret-table-10" },
  ];

  for (const t of tables) {
    await prisma.table.create({
      data: {
        ...t,
        restaurantId: restaurant.id,
      },
    });
  }

  console.log("📂 Creating 6 Cuisine Categories...");
  const catCoastal = await prisma.category.create({
    data: { name: "Coastal Seafood & Curries", cuisine: "COASTAL", displayOrder: 1, restaurantId: restaurant.id },
  });
  const catPunjabi = await prisma.category.create({
    data: { name: "Punjabi Delicacies", cuisine: "PUNJABI", displayOrder: 2, restaurantId: restaurant.id },
  });
  const catTandoor = await prisma.category.create({
    data: { name: "Tandoor & Charcoal Grills", cuisine: "TANDOORI", displayOrder: 3, restaurantId: restaurant.id },
  });
  const catChinese = await prisma.category.create({
    data: { name: "Indo-Chinese Wok", cuisine: "CHINESE", displayOrder: 4, restaurantId: restaurant.id },
  });
  const catBreadsRice = await prisma.category.create({
    data: { name: "Rice, Biryani & Breads", cuisine: "BREADS_RICE", displayOrder: 5, restaurantId: restaurant.id },
  });
  const catBeverages = await prisma.category.create({
    data: { name: "Beverages, Sodas & Desserts", cuisine: "BEVERAGES", displayOrder: 6, restaurantId: restaurant.id },
  });

  console.log("🍛 Seeding 48 Dishes with Portions & Servings...");

  const menuData = [
    // --- 1. COASTAL SEAFOOD (8 dishes) ---
    {
      categoryId: catCoastal.id,
      name: "Surmai Rava Fry",
      description: "Crispy semolina crusted kingfish steaks marinated in spicy Malvani red masala.",
      dietary: "SEAFOOD",
      spiciness: "SPICY",
      cuisine: "COASTAL",
      tags: "fish,crispy,malvani,seafood,starter",
      isAvailable: true,
      stockQuantity: 20,
      variants: [
        { variantName: "Single (1 pc)", price: 340, servesMin: 1, servesMax: 1 },
        { variantName: "Double (2 pcs)", price: 620, servesMin: 2, servesMax: 2 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Goan Prawns Curry",
      description: "Juicy sea prawns simmered in a coconut milk and tangy kokum gravy.",
      dietary: "SEAFOOD",
      spiciness: "MEDIUM",
      cuisine: "COASTAL",
      tags: "prawns,coconut,kokum,curry,goan",
      isAvailable: true,
      stockQuantity: 25,
      variants: [
        { variantName: "Half", price: 280, servesMin: 1, servesMax: 1 },
        { variantName: "Full", price: 490, servesMin: 2, servesMax: 3 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Mangalorean Chicken Ghee Roast",
      description: "Tender chicken morsels roasted in clarified desi ghee with dry roasted Byadgi spices.",
      dietary: "NON_VEG",
      spiciness: "SPICY",
      cuisine: "COASTAL",
      tags: "ghee roast,mangalorean,chicken,spicy,signature",
      isAvailable: true,
      stockQuantity: 30,
      variants: [
        { variantName: "Half", price: 260, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 460, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Pomfret Tawa Masala",
      description: "Whole fresh pomfret shallow fried with fiery coastal green chili and garlic paste.",
      dietary: "SEAFOOD",
      spiciness: "SPICY",
      cuisine: "COASTAL",
      tags: "pomfret,whole fish,seafood,tawa fry",
      isAvailable: true,
      stockQuantity: 15,
      variants: [
        { variantName: "Medium", price: 480, servesMin: 1, servesMax: 1 },
        { variantName: "Large", price: 680, servesMin: 2, servesMax: 2 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Koliwada Prawns Crispy",
      description: "Batter-fried Mumbai fishermen style prawns dusted with carom and red chili powder.",
      dietary: "SEAFOOD",
      spiciness: "MEDIUM",
      cuisine: "COASTAL",
      tags: "prawns,koliwada,crispy,starter",
      isAvailable: true,
      stockQuantity: 25,
      variants: [{ variantName: "Regular", price: 360, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catCoastal.id,
      name: "Neer Dosa",
      description: "Delicate, lace-like steamed rice crepes that melt in your mouth.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "COASTAL",
      tags: "dosa,rice,crepe,gluten-free,vegan",
      isAvailable: true,
      stockQuantity: 50,
      variants: [
        { variantName: "Plate of 3", price: 90, servesMin: 1, servesMax: 1 },
        { variantName: "Plate of 5", price: 140, servesMin: 2, servesMax: 2 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Malabar Fish Curry",
      description: "Kerala style kingfish cooked with shallots, curry leaves, and Kudampuli extract.",
      dietary: "SEAFOOD",
      spiciness: "MEDIUM",
      cuisine: "COASTAL",
      tags: "kerala,malabar,fish,curry",
      isAvailable: true,
      stockQuantity: 20,
      variants: [
        { variantName: "Half", price: 290, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 510, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catCoastal.id,
      name: "Solkadhi",
      description: "Refreshing traditional digestif drink made from fresh coconut milk and wild kokum.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "COASTAL",
      tags: "digestif,kokum,drink,healthy",
      isAvailable: true,
      stockQuantity: 40,
      variants: [{ variantName: "Glass", price: 70, servesMin: 1, servesMax: 1 }],
    },

    // --- 2. PUNJABI DELICACIES (8 dishes) ---
    {
      categoryId: catPunjabi.id,
      name: "Murgh Makhani (Butter Chicken)",
      description: "Tandoori chicken simmered in a silky tomato, cashew, and churned butter gravy.",
      dietary: "NON_VEG",
      spiciness: "MILD",
      cuisine: "PUNJABI",
      tags: "butter chicken,creamy,popular,bestseller",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 290, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 520, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Chicken Tikka Masala",
      description: "Char-grilled smoky tandoori chicken tikka chunks simmered in a spiced tomato-onion cream gravy.",
      dietary: "NON_VEG",
      spiciness: "MEDIUM",
      cuisine: "PUNJABI",
      tags: "chicken tikka masala,chicken tikka,tikka masala,popular,bestseller",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 290, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 520, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Dal Makhani Amritsari",
      description: "Whole black urad lentils slow-cooked overnight with cream and fresh butter.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "PUNJABI",
      tags: "dal,lentil,creamy,comfort",
      isAvailable: true,
      stockQuantity: 50,
      variants: [
        { variantName: "Half", price: 190, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 340, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Sarson Ka Saag with Makki Roti",
      description: "Fresh winter mustard greens tempered with garlic and served with 2 cornmeal rotis.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "PUNJABI",
      tags: "saag,makki roti,punjabi,traditional",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Combo (Saag + 2 Rotis)", price: 280, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catPunjabi.id,
      name: "Amritsari Kulcha with Chole",
      description: "Crispy layered spiced potato bread cooked in tandoor, served with tangy chickpeas.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "PUNJABI",
      tags: "kulcha,chole,amritsari,street",
      isAvailable: true,
      stockQuantity: 35,
      variants: [{ variantName: "Plate", price: 180, servesMin: 1, servesMax: 1 }],
    },
    {
      categoryId: catPunjabi.id,
      name: "Paneer Tikka Masala",
      description: "Char-grilled cottage cheese cubes cooked in rich onion-tomato masala.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "PUNJABI",
      tags: "paneer,tikka,gravy,veg bestseller",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 240, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 420, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Kadhai Chicken Patiala",
      description: "Chicken cooked with freshly crushed coriander seeds and crunchy bell peppers in a wok.",
      dietary: "NON_VEG",
      spiciness: "SPICY",
      cuisine: "PUNJABI",
      tags: "kadhai,chicken,patiala,spicy",
      isAvailable: true,
      stockQuantity: 30,
      variants: [
        { variantName: "Half", price: 280, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 490, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Pindi Chole Masala",
      description: "Authentic dark Rawalpindi style chickpeas simmered with anardana (pomegranate seeds).",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "PUNJABI",
      tags: "chole,pindi,vegan,healthy",
      isAvailable: true,
      stockQuantity: 35,
      variants: [
        { variantName: "Half", price: 160, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 280, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catPunjabi.id,
      name: "Punjabi Lassi",
      description: "Traditional thick hand-churned sweet yogurt beverage topped with clotted malai.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "PUNJABI",
      tags: "lassi,yogurt,sweet,beverage",
      isAvailable: true,
      stockQuantity: 50,
      variants: [{ variantName: "Large Glass (400ml)", price: 90, servesMin: 1, servesMax: 1 }],
    },

    // --- 3. TANDOOR & CHARCOAL GRILLS (8 dishes) ---
    {
      categoryId: catTandoor.id,
      name: "Tandoori Chicken",
      description: "Whole bone-in chicken marinated in hung curd and Kashmiri chili, roasted over clay embers.",
      dietary: "NON_VEG",
      spiciness: "SPICY",
      cuisine: "TANDOORI",
      tags: "tandoori,chicken,grill,bestseller",
      isAvailable: true,
      stockQuantity: 35,
      variants: [
        { variantName: "Half (4 pcs)", price: 280, servesMin: 1, servesMax: 2 },
        { variantName: "Full (8 pcs)", price: 490, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catTandoor.id,
      name: "Murgh Malai Tikka",
      description: "Boneless chicken marinated with cream cheese, green cardamom, and roasted garlic.",
      dietary: "NON_VEG",
      spiciness: "MILD",
      cuisine: "TANDOORI",
      tags: "malai tikka,mild,creamy,starter",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Regular (6 pcs)", price: 330, servesMin: 2, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Bhatti Ka Murgh",
      description: "Rustic charcoal-grilled chicken flavored with pounded black pepper and mustard oil.",
      dietary: "NON_VEG",
      spiciness: "EXTRA_SPICY",
      cuisine: "TANDOORI",
      tags: "bhatti,smoky,pepper,tandoor",
      isAvailable: true,
      stockQuantity: 25,
      variants: [{ variantName: "Regular (4 pcs)", price: 320, servesMin: 2, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Tandoori Paneer Shashlik",
      description: "Thick cottage cheese cubes skewered with capsicum, tomatoes, and charred onions.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "TANDOORI",
      tags: "paneer,tikka,veg starter,grill",
      isAvailable: true,
      stockQuantity: 40,
      variants: [{ variantName: "Regular (6 pcs)", price: 260, servesMin: 2, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Dahi Ke Kebab",
      description: "Crisp outside and molten inside hung curd patties infused with mint and saffron.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "TANDOORI",
      tags: "dahi,kebab,soft,starter",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Regular (6 pcs)", price: 240, servesMin: 2, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Mutton Seekh Kebab",
      description: "Hand-pounded spiced lamb mince skewered and roasted to juicy perfection.",
      dietary: "NON_VEG",
      spiciness: "SPICY",
      cuisine: "TANDOORI",
      tags: "mutton,seekh,kebab,juicy",
      isAvailable: true,
      stockQuantity: 20,
      variants: [{ variantName: "Regular (4 skewers)", price: 390, servesMin: 2, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Tandoori Soya Chaap",
      description: "High-protein soya chunks marinated in tandoori spices and char-grilled.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "TANDOORI",
      tags: "soya,chaap,veg protein,grill",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Regular", price: 220, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catTandoor.id,
      name: "Tandoori Mushroom Tikka",
      description: "Button mushrooms stuffed with spiced cheese and roasted in clay oven.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "TANDOORI",
      tags: "mushroom,stuffed,tandoori",
      isAvailable: true,
      stockQuantity: 25,
      variants: [{ variantName: "Regular", price: 240, servesMin: 1, servesMax: 2 }],
    },

    // --- 4. INDO-CHINESE WOK (8 dishes) ---
    {
      categoryId: catChinese.id,
      name: "Veg Hakka Noodles",
      description: "Wok-tossed noodles with crunchy julienned bell peppers, carrots, and spring onions.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "CHINESE",
      tags: "noodles,hakka,chinese,veg",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 160, servesMin: 1, servesMax: 1 },
        { variantName: "Full", price: 260, servesMin: 2, servesMax: 3 },
      ],
    },
    {
      categoryId: catChinese.id,
      name: "Chicken Schezwan Fried Rice",
      description: "Long-grain rice wok-tossed with egg, chicken, and pungent homemade Schezwan chili paste.",
      dietary: "NON_VEG",
      spiciness: "EXTRA_SPICY",
      cuisine: "CHINESE",
      tags: "rice,schezwan,spicy,chinese",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 210, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 340, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catChinese.id,
      name: "Chilli Paneer (Dry)",
      description: "Golden fried cottage cheese cubes tossed with capsicum, green chilies, and dark soy.",
      dietary: "VEG",
      spiciness: "SPICY",
      cuisine: "CHINESE",
      tags: "paneer,chilli,starter,chinese",
      isAvailable: true,
      stockQuantity: 35,
      variants: [{ variantName: "Regular", price: 240, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catChinese.id,
      name: "Chicken Manchurian (Gravy)",
      description: "Minced chicken dumplings in a ginger, garlic, and coriander flavored dark soy sauce.",
      dietary: "NON_VEG",
      spiciness: "MEDIUM",
      cuisine: "CHINESE",
      tags: "manchurian,chicken,gravy",
      isAvailable: true,
      stockQuantity: 30,
      variants: [
        { variantName: "Half", price: 220, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 360, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catChinese.id,
      name: "Crispy Corn Pepper Salt",
      description: "Crispy fried sweet corn kernels tossed with crushed black pepper, sea salt, and scallions.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "CHINESE",
      tags: "corn,crispy,starter,snack",
      isAvailable: true,
      stockQuantity: 35,
      variants: [{ variantName: "Regular", price: 190, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catChinese.id,
      name: "Kung Pao Chicken",
      description: "Diced chicken tossed with fiery dried red chilies, bell peppers, and crunchy roasted peanuts.",
      dietary: "NON_VEG",
      spiciness: "SPICY",
      cuisine: "CHINESE",
      tags: "kung pao,chicken,peanuts,szechuan",
      isAvailable: true,
      stockQuantity: 25,
      variants: [{ variantName: "Regular", price: 310, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catChinese.id,
      name: "Burnt Garlic Fried Rice",
      description: "Aromatic basmati rice tossed with golden caramelized garlic flakes and garden veggies.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "CHINESE",
      tags: "garlic,fried rice,aromatic",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Half", price: 160, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 260, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catChinese.id,
      name: "Veg Spring Rolls",
      description: "Golden crispy wrapped pastry rolls stuffed with shredded glass noodles and cabbage.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "CHINESE",
      tags: "spring rolls,crispy,starter",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Regular (6 pcs)", price: 180, servesMin: 1, servesMax: 2 }],
    },

    // --- 5. RICE, BIRYANI & BREADS (8 dishes) ---
    {
      categoryId: catBreadsRice.id,
      name: "Hyderabadi Chicken Dum Biryani",
      description: "Aged long-grain basmati rice and marinated chicken cooked on slow 'dum' with saffron milk.",
      dietary: "NON_VEG",
      spiciness: "MEDIUM",
      cuisine: "BREADS_RICE",
      tags: "biryani,chicken,hyderabadi,dum,signature",
      isAvailable: true,
      stockQuantity: 45,
      variants: [
        { variantName: "Half", price: 240, servesMin: 1, servesMax: 1 },
        { variantName: "Full", price: 410, servesMin: 2, servesMax: 3 },
      ],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Veg Dum Biryani with Raita",
      description: "Fragrant basmati rice layered with garden vegetables, mint, and fried onions.",
      dietary: "VEG",
      spiciness: "MEDIUM",
      cuisine: "BREADS_RICE",
      tags: "veg biryani,dum,raita",
      isAvailable: true,
      stockQuantity: 35,
      variants: [
        { variantName: "Half", price: 190, servesMin: 1, servesMax: 1 },
        { variantName: "Full", price: 320, servesMin: 2, servesMax: 3 },
      ],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Jeera Basmati Rice",
      description: "Steamed premium basmati rice tempered with aromatic royal cumin seeds and pure ghee.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "jeera rice,cumin,staple",
      isAvailable: true,
      stockQuantity: 60,
      variants: [
        { variantName: "Half", price: 110, servesMin: 1, servesMax: 2 },
        { variantName: "Full", price: 180, servesMin: 3, servesMax: 4 },
      ],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Steamed Basmati Rice",
      description: "Fluffy steamed long-grain basmati rice.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "plain rice,steamed,gluten-free",
      isAvailable: true,
      stockQuantity: 60,
      variants: [{ variantName: "Full", price: 130, servesMin: 2, servesMax: 3 }],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Butter Naan",
      description: "Soft, leavened fine flour bread baked on the inner wall of the clay tandoor, brushed with butter.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "naan,bread,butter",
      isAvailable: true,
      stockQuantity: 100,
      variants: [{ variantName: "Single", price: 55, servesMin: 1, servesMax: 1 }],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Garlic Coriander Naan",
      description: "Tandoori naan topped with roasted minced garlic and fresh coriander leaves.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "garlic naan,bread,tandoor",
      isAvailable: true,
      stockQuantity: 80,
      variants: [{ variantName: "Single", price: 70, servesMin: 1, servesMax: 1 }],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Tandoori Roti",
      description: "Wholesome stone-ground wheat bread baked in clay tandoor.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "roti,wheat,healthy",
      isAvailable: true,
      stockQuantity: 120,
      variants: [{ variantName: "Single", price: 35, servesMin: 1, servesMax: 1 }],
    },
    {
      categoryId: catBreadsRice.id,
      name: "Laccha Paratha",
      description: "Multi-layered flaky whole wheat bread roasted with ghee.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BREADS_RICE",
      tags: "paratha,flaky,layered",
      isAvailable: true,
      stockQuantity: 70,
      variants: [{ variantName: "Single", price: 60, servesMin: 1, servesMax: 1 }],
    },

    // --- 6. BEVERAGES, SODAS & DESSERTS (8 dishes) ---
    // COCA COLA IS SEEDED OUT OF STOCK (stockQuantity = 0) FOR INTELLIGENT ALTERNATIVE DEMO
    {
      categoryId: catBeverages.id,
      name: "Coca Cola (Can 330ml)",
      description: "Chilled classic carbonated cola can.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "coke,cola,soda,cold drink",
      isAvailable: false,
      stockQuantity: 0, // OUT OF STOCK SPECIFICALLY FOR DEMO
      suggestedAlts: "Thums Up,Fresh Lime Soda,Sprite",
      variants: [
        { variantName: "Can (330ml)", volumeMl: 330, sizeCategory: "SMALL", price: 60, servesMin: 1, servesMax: 1 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Thums Up",
      description: "Strong spicy carbonated cola with authentic Indian masala punch.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "thums up,cola,soda,alternative",
      isAvailable: true,
      stockQuantity: 40,
      variants: [
        { variantName: "Can (330ml)", volumeMl: 330, sizeCategory: "SMALL", price: 60, servesMin: 1, servesMax: 1 },
        { variantName: "Bottle (750ml)", volumeMl: 750, sizeCategory: "LARGE", price: 110, servesMin: 2, servesMax: 3 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Sprite",
      description: "Clear lemon-lime carbonated soda served chilled with lime wedge.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "sprite,lemon,soda,chilled",
      isAvailable: true,
      stockQuantity: 25,
      variants: [
        { variantName: "Can (330ml)", volumeMl: 330, sizeCategory: "SMALL", price: 60, servesMin: 1, servesMax: 1 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Fresh Lime Soda",
      description: "Freshly squeezed Meyer lemons with sparkling soda water (choice of sweet, salted, or mixed).",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "lime soda,refreshing,popular,mocktail",
      isAvailable: true,
      stockQuantity: 100,
      variants: [
        { variantName: "Glass (300ml)", volumeMl: 300, sizeCategory: "REGULAR", price: 80, servesMin: 1, servesMax: 1 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Virgin Mojito",
      description: "Muddled fresh garden mint, lime chunks, raw cane sugar, and sparkling soda over crushed ice.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "mojito,mint,mocktail,chilled",
      isAvailable: true,
      stockQuantity: 50,
      variants: [
        { variantName: "Tall Glass (400ml)", volumeMl: 400, sizeCategory: "LARGE", price: 120, servesMin: 1, servesMax: 1 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Mineral Water",
      description: "Sealed 1 Litre packaged natural mineral water bottle.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "BEVERAGES",
      tags: "water,packaged,hydration",
      isAvailable: true,
      stockQuantity: 100,
      variants: [
        { variantName: "1 Litre Sealed Bottle", volumeMl: 1000, sizeCategory: "LARGE", price: 30, servesMin: 1, servesMax: 2 }
      ],
    },
    {
      categoryId: catBeverages.id,
      name: "Gulab Jamun with Warm Rabdi",
      description: "Golden fried condensed milk dumplings soaked in cardamom rose syrup, topped with thick rabdi.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "DESSERTS",
      tags: "gulab jamun,rabdi,dessert,sweet",
      isAvailable: true,
      stockQuantity: 30,
      variants: [{ variantName: "Plate of 2", price: 110, servesMin: 1, servesMax: 2 }],
    },
    {
      categoryId: catBeverages.id,
      name: "Matka Kulfi with Roasted Pistachio",
      description: "Traditional slow-reduced saffron and pistachio ice cream served frozen in clay earthenware.",
      dietary: "VEG",
      spiciness: "MILD",
      cuisine: "DESSERTS",
      tags: "kulfi,matka,ice cream,pistachio",
      isAvailable: true,
      stockQuantity: 25,
      variants: [{ variantName: "Earthen Pot", price: 120, servesMin: 1, servesMax: 1 }],
    },
  ];

  for (const item of menuData) {
    const { variants, ...dishInfo } = item;
    const createdDish = await prisma.menuItem.create({
      data: {
        ...dishInfo,
        variants: {
          create: variants,
        },
      },
    });
    console.log(`  ✓ ${createdDish.name} [${createdDish.cuisine}] (${variants.length} variants)`);
  }

  console.log(`\n🎉 Successfully seeded ${menuData.length} authentic dishes across 6 cuisines!`);
  console.log(`⚠️ Demo stock note: 'Coca Cola (Can 330ml)' is seeded with stockQuantity = 0 for testing.`);
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
