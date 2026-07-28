const mongoose = require("mongoose");

mongoose.set("strictQuery", true);
mongoose.set("sanitizeFilter", true);

const DOCUMENT_STATUSES = [
    "Template",
    "Archive",
    "Resource",
    "Active",
    "Folder",
    "Locked",
];

const DOCUMENT_COLLECTIONS = ["trending", "archive", "others"];
const DOCUMENT_ICONS = ["folder", "file", "book", "note", "castle"];
const SUBJECT_ICONS = ["Code2", "Shield", "Cloud", "Cpu", "Radar"];

const DocumentSchema = new mongoose.Schema(
    {
        sourceId: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
        collection: { type: String, required: true, enum: DOCUMENT_COLLECTIONS },
        docNumber: { type: String, required: true, trim: true, maxlength: 32 },
        title: { type: String, required: true, trim: true, maxlength: 160 },
        description: { type: String, required: true, trim: true, maxlength: 1000 },
        status: { type: String, required: true, enum: DOCUMENT_STATUSES },
        tags: [{ type: String, trim: true, maxlength: 40 }],
        modifiedAgo: { type: String, required: true, trim: true, maxlength: 32 },
        trending: { type: Boolean, default: false },
        locked: { type: Boolean, default: false },
        image: { type: String, trim: true, maxlength: 255 },
        icon: { type: String, enum: DOCUMENT_ICONS },
        year: { type: Number, min: 1, max: 12 },
        sortOrder: { type: Number, default: 0, min: 0, max: 100000 },
    },
    {
        timestamps: true,
        versionKey: false,
        strict: true,
        autoIndex: true,
    }
);

DocumentSchema.index({ collection: 1, sortOrder: 1, title: 1 });
DocumentSchema.index({ sourceId: 1 });
DocumentSchema.index({ year: 1, sortOrder: 1 });
DocumentSchema.index({ title: "text", description: "text", docNumber: "text", tags: "text" });

const SubjectSchema = new mongoose.Schema(
    {
        sourceId: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
        inventoryId: { type: String, required: true, trim: true, maxlength: 32 },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, required: true, trim: true, maxlength: 300 },
        iconName: { type: String, required: true, enum: SUBJECT_ICONS },
        volumeLabel: { type: String, required: true, trim: true, maxlength: 32 },
        headerColor: { type: String, required: true, trim: true, maxlength: 16 },
        sortOrder: { type: Number, default: 0, min: 0, max: 100000 },
    },
    {
        timestamps: true,
        versionKey: false,
        strict: true,
        autoIndex: true,
    }
);

SubjectSchema.index({ inventoryId: 1, sortOrder: 1, title: 1 });
SubjectSchema.index({ sourceId: 1 });

const Document = mongoose.models.Document || mongoose.model("Document", DocumentSchema);
const Subject = mongoose.models.Subject || mongoose.model("Subject", SubjectSchema);

module.exports = {
    mongoose,
    Document,
    Subject,
    DOCUMENT_STATUSES,
    DOCUMENT_COLLECTIONS,
    DOCUMENT_ICONS,
    SUBJECT_ICONS,
};
