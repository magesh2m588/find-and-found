require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Notification = require('../models/Notification');
const ReturnHistory = require('../models/ReturnHistory');
const Activity = require('../models/Activity');

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  const passwordHash = await bcrypt.hash('Password123!', 12);
  const admin = await User.findOneAndUpdate({ email: 'admin@findit.local' }, { $set: { name: 'FindIt Admin', passwordHash, role: 'admin' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  const alex = await User.findOneAndUpdate({ email: 'alex@findit.local' }, { $set: { name: 'Alex Kumar', passwordHash, role: 'user' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  const priya = await User.findOneAndUpdate({ email: 'priya@findit.local' }, { $set: { name: 'Priya Shah', passwordHash, role: 'user' } }, { upsert: true, new: true, setDefaultsOnInsert: true });

  const sampleItems = [
    { title: 'Black Laptop Backpack', description: 'A black laptop backpack with blue zipper lining and a student ID pocket.', type: 'Lost', category: 'Bags', location: 'Central Library, 2nd Floor', date: new Date('2026-11-28'), owner: alex._id, status: 'Active' },
    { title: 'Dell Laptop Backpack', description: 'Found a black Dell backpack with blue lining near the library computers.', type: 'Found', category: 'Bags', location: 'Central Library', date: new Date('2026-11-29'), owner: priya._id, status: 'Active' },
    { title: 'Silver Smartphone', description: 'Silver smartphone with a blue silicone case and a small corner crack.', type: 'Lost', category: 'Electronics', location: 'Canteen', date: new Date('2026-12-03'), owner: priya._id, status: 'Active' },
    { title: 'University Water Bottle', description: 'Blue stainless steel bottle with a college sticker on the side.', type: 'Found', category: 'Other', location: 'Sports Block', date: new Date('2026-12-08'), owner: alex._id, status: 'Active' },
    { title: 'Blue Spiral Notebook', description: 'Blue spiral notebook containing a fictional project timetable and sticker.', type: 'Lost', category: 'Books', location: 'Lecture Hall B', date: new Date('2026-12-10'), owner: alex._id, status: 'Active' },
    { title: 'Student ID Card', description: 'Found a blue-bordered student ID card with a fictional student name.', type: 'Found', category: 'ID Cards', location: 'Main Entrance', date: new Date('2026-12-11'), owner: priya._id, status: 'Active' }
  ];
  const items = [];
  for (const data of sampleItems) {
    const item = await Item.findOneAndUpdate({ title: data.title, type: data.type }, { $set: data }, { upsert: true, new: true, setDefaultsOnInsert: true });
    items.push(item);
  }

  const [lostBag, foundBag, lostPhone, foundBottle, lostNotebook, foundCard] = items;
  const claimSpecs = [
    { itemId: foundBag._id, claimantId: alex._id, claimantName: alex.name, claimantEmail: alex.email, lostItemId: lostBag._id, message: 'The backpack has my Dell laptop sleeve and a blue zipper pull. It was lost in the library.', identifyingDetails: 'Student badge pocket and blue zipper lining.', matchScore: 82, status: 'Pending' },
    { itemId: foundBottle._id, claimantId: priya._id, claimantName: priya.name, claimantEmail: priya.email, lostItemId: null, message: 'The bottle has a small scratch and my initials under the base.', identifyingDetails: 'Initials P.S. under the base.', matchScore: 74, status: 'Under Verification' },
    { itemId: foundCard._id, claimantId: alex._id, claimantName: alex.name, claimantEmail: alex.email, lostItemId: lostNotebook._id, message: 'I can identify the student number and the issued department.', identifyingDetails: 'Department and student number visible on the card.', matchScore: 68, status: 'Approved' }
  ];
  for (const spec of claimSpecs) {
    await Claim.findOneAndUpdate({ itemId: spec.itemId, claimantId: spec.claimantId }, { $set: spec }, { upsert: true, new: true, setDefaultsOnInsert: true });
  }
  const completedClaim = await Claim.findOne({ itemId: foundCard._id, claimantId: alex._id, status: 'Approved' });
  if (completedClaim) {
    completedClaim.status = 'Completed';
    completedClaim.reviewedBy = admin._id;
    completedClaim.reviewedAt = new Date();
    await completedClaim.save();
    foundCard.status = 'Returned';
    await foundCard.save();
    await ReturnHistory.findOneAndUpdate(
      { claimId: completedClaim._id },
      { $set: { claimId: completedClaim._id, itemId: foundCard._id, lostItemId: lostNotebook._id, claimantId: alex._id, adminId: admin._id, handoverDate: new Date('2026-12-12T10:30:00Z'), handoverNotes: 'Identity verified and item handed over at the administration desk.' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  console.log('Seed complete');
  console.log('Demo login: admin@findit.local / Password123!');
  await mongoose.disconnect();
}
seed().catch(error => { console.error(error); process.exit(1); });
