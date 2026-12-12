/**
 * Application configuration: roles, navigation, departments and demo accounts.
 */
export const APP = {
  name: 'VN-Classifier',
  tagline: 'Powered by HCMUT',
  storagePrefix: 'vnc:v1:',
  maxUploadBytes: 15 * 1024 * 1024,
  autoRouteThreshold: 0.8, // confidence above which a suggestion is considered "high confidence"
  paths: {
    model: 'assets/model/model.json',
    metrics: 'assets/model/metrics.json',
    dataset: 'assets/data/vsfc.json',
    seed: 'assets/data/seed_documents.json',
  },
};

/** The four departments the model predicts (keys match model.json labels). */
export const DEPARTMENTS = [
  { key: 'lecturer', code: 'TCCB', nameEn: 'Personnel & Faculty Affairs', nameVi: 'Phòng Tổ chức – Cán bộ' },
  { key: 'training_program', code: 'ĐT', nameEn: 'Academic Affairs', nameVi: 'Phòng Đào tạo' },
  { key: 'facility', code: 'QT', nameEn: 'Facilities & Asset Management', nameVi: 'Phòng Quản trị Thiết bị' },
  { key: 'others', code: 'CTSV', nameEn: 'Student Affairs', nameVi: 'Phòng Công tác Sinh viên' },
];

/** Units a reviewer can notify; they are routing targets, not model classes. */
export const RELATED_UNITS = ['Finance Office', 'Procurement Office', 'IT Center', 'Library', 'Faculty Office'];

export const ROLES = {
  dept_head: { label: 'Department Head', home: 'dashboard.html' },
  data_scientist: { label: 'Data Scientist', home: 'workspace.html' },
  board: { label: 'Board of Directors', home: 'executive.html' },
  admin: { label: 'Administrator', home: 'admin.html' },
};

/** Sidebar navigation. `roles` lists who can open the page (enforced by requireRole). */
export const NAV = [
  {
    id: 'dashboard',
    href: 'dashboard.html',
    label: 'Dashboard',
    roles: ['dept_head', 'data_scientist', 'board', 'admin'],
  },
  { id: 'upload', href: 'upload.html', label: 'Upload document', roles: ['dept_head', 'admin'] },
  { id: 'results', href: 'results.html', label: 'Results', roles: ['dept_head', 'data_scientist', 'board', 'admin'] },
  { id: 'feedback', href: 'feedback.html', label: 'Feedback', roles: ['dept_head'] },
  {
    id: 'executive',
    href: 'executive.html',
    label: 'Executive report',
    section: 'Management',
    roles: ['board', 'admin'],
  },
  {
    id: 'workspace',
    href: 'workspace.html',
    label: 'Model workspace',
    section: 'Data science',
    roles: ['data_scientist'],
  },
  { id: 'admin', href: 'admin.html', label: 'Administration', section: 'System', roles: ['admin'] },
];

/**
 * Demo accounts. Passwords are stored as salted SHA-256 hashes (see js/lib/sha256.js);
 * the plain passwords are listed in the README because this is an academic demo.
 */
export const SEED_USERS = [
  {
    id: 'u-facilities',
    name: 'Nguyễn Văn An',
    email: 'head.facilities@hcmut.edu.vn',
    role: 'dept_head',
    department: 'facility',
    passwordHash: '8efb4555037caae2c52d48b926ebe9629b8f54786c3468cf31f4f99034cec038',
  },
  {
    id: 'u-academic',
    name: 'Trần Thị Bình',
    email: 'head.academic@hcmut.edu.vn',
    role: 'dept_head',
    department: 'training_program',
    passwordHash: 'e5385cce34533868731211ce36d9bc7a545da993b2bad9157089579e7ebb87e1',
  },
  {
    id: 'u-personnel',
    name: 'Lê Văn Cường',
    email: 'head.personnel@hcmut.edu.vn',
    role: 'dept_head',
    department: 'lecturer',
    passwordHash: '183a75b1dafcb56b3395f97948651c56d7bb4cd37cd19d580ac80c2e5670f297',
  },
  {
    id: 'u-student',
    name: 'Phạm Thị Dung',
    email: 'head.student@hcmut.edu.vn',
    role: 'dept_head',
    department: 'others',
    passwordHash: 'df2d5e752ffcee80beb607762b03ff18b8cf7146b8b4680fb8510b2c73c5dd87',
  },
  {
    id: 'u-ds',
    name: 'Hoàng Minh Đức',
    email: 'data.scientist@hcmut.edu.vn',
    role: 'data_scientist',
    department: null,
    passwordHash: '6a3c199f5604187cec659830e41f7b4ee6d470f77afdceedcfe4b45288bc1dae',
  },
  {
    id: 'u-board',
    name: 'Võ Thanh Hà',
    email: 'board@hcmut.edu.vn',
    role: 'board',
    department: null,
    passwordHash: 'd303b2b02aa912beb89ee53aee4dfc7f12c6b5b5ae16886938072330c7695936',
  },
  {
    id: 'u-admin',
    name: 'System Administrator',
    email: 'admin@hcmut.edu.vn',
    role: 'admin',
    department: null,
    passwordHash: '296c806f1f9dfe06c015c3d1958f0fbec8b8287bc6941fe20ad01f0ef6dd4970',
  },
];

export const deptByKey = (key) => DEPARTMENTS.find((d) => d.key === key);
