# User manual

For everyone who uses the Access Control application: administrators, managers and regular users. No technical knowledge is needed.

## 1. What the application does

Access Control lets an organisation decide **who can see and change what**:

- **Users** are the people who sign in.
- **Departments** group users (for example IT, Finance).
- **Roles** describe what a person may do (for example Admin, Auditor).
- A **role mapping** says which roles are allowed in which department.
- **Screen access** says, for each role, which screens it can **read** (view) or **write** (create, edit, delete).
- The **audit log** records who changed what and when.

What you see depends on your role. If a screen is missing from your menu, your role has no access to it; ask an administrator.

## 2. Signing in and out

1. Open the application address and click **Sign in**.
2. Enter your **username** and **password** and press **Sign in**. Use the eye icon to show or hide the password.
3. You land on the **Dashboard** (or the first screen your role can use).

Good to know:

- You stay signed in while you work; the session renews itself in the background. A session lasts at most **7 days**, then you are asked to sign in again.
- After **5 wrong passwords** in a row, sign-in is paused for **15 minutes**. Wait, then try again, or ask an administrator.
- If your account is disabled you will see a message; contact an administrator.
- **Sign out** from the menu under your name (top right). Do this on shared computers.
- If you see "Your session has expired", just sign in again.

## 3. Finding your way around

```text
+-----------+----------------------------------------------+
| Menu      |  [collapse] ........ language theme bell user |
| (left)    |----------------------------------------------|
|           |  Page title                       [New ...]  |
|           |  Search  Filters                             |
|           |  Table of records                            |
+-----------+----------------------------------------------+
```

- **Left menu**: your screens, grouped under *General* and *Administration*. The arrow button at the top collapses it to icons.
- **On a phone or small window** the menu is hidden: tap the menu button (three lines) at the top left.
- **Top right**: language, light/dark theme, notifications (bell) and your profile menu.

## 4. Header tools

**Language**: click the globe icon and choose English or தமிழ். Your choice is remembered.

**Theme**: click the sun/moon icon and choose **Light**, **Dark** or **System** (follows your device).

**Notifications** (bell): a red number shows how many you have not read. Click the bell to open the list:

- Click a notification to mark it read.
- **Mark all as read** clears the counter.
- Scroll to the bottom to load older notifications.
- You are notified, for example, when your account is created, when an administrator changes your details, or when your role's screen access changes.

**Your profile menu**: shows your name, email, role and department, and the **Sign out** button.

## 5. Working with tables

All lists work the same way:

- **Search** box: type the start of a name, username or email. Results update as you type.
- **Filters** (where available, e.g. department and role on Users).
- **Scrolling** loads more rows automatically, so even very large lists stay fast. The bottom line shows how many rows are loaded out of the total.
- On narrow screens some columns are hidden to keep the table readable.
- **Edit** (pencil) and **Delete** (bin) icons appear only if your role has **write** access to that screen.
- Every record shows who created and last changed it, and when (on wider screens).

## 6. Screens

### Dashboard

Counts of users, active users, roles, departments and role mappings, plus shortcuts to your other screens. Each shortcut shows whether you have *Read* or *Read & write* access.

### Users (Administration)

- **New user**: fill in full name, username (letters, digits, dot, underscore, hyphen; cannot be changed later), email, password, department and role, and choose whether the user is active. The role list only shows roles mapped to the chosen department.
- Passwords need at least **10 characters** with an upper-case letter, a lower-case letter and a digit.
- **Edit**: change name, email, department, role or status. Leave the password empty to keep it; enter a new one to reset it (the user's sessions can no longer be renewed, so they must sign in again within 24 hours at most).
- **Delete**: asks for confirmation. The user is signed out and can no longer sign in. You cannot delete or deactivate your own account.
- Use the **Department** and **Role** filters above the table to narrow the list.

### Roles (Administration)

- **New role**: name, description, active switch.
- The **System** role (Admin) is protected: it cannot be renamed, deactivated or deleted.
- A role that still has users cannot be deleted; move those users to another role first. Deleting a role also removes its mappings and screen access.
- A role is marked inactive to stop everybody holding it from using the application.

### Departments (Administration)

- **New department**: name, description, active switch.
- A department that still has users cannot be deleted. Deleting removes its role mappings.

### Role mapping (Administration)

Defines which roles can be used in which department.

- **New mapping**: choose a role and a department. A user can only be given a role that is mapped to their department.
- Remove a mapping with the bin icon. A mapping that users still rely on cannot be removed (the bin is hidden).

### Screen access (Administration)

Controls what each role can do on each screen.

1. Choose a **role**.
2. Tick **Read** (view the screen) and/or **Write** (also create, edit, delete). Ticking Write also ticks Read.
3. The checkboxes in the header tick a whole column at once.
4. Press **Save access**. **Discard changes** puts everything back.

Changes apply within seconds, even for people who are already signed in; they receive a notification. The system Admin role is locked so administrators can never lose access.

### Access overview (Administration)

One place to see everything: summary cards on top and tabs for **Users**, **Roles**, **Departments** and **Role mapping**, with search. It is read-only.

### Audit logs (Administration)

A complete history of changes: who did it, when, which action (created, updated, deleted, signed in, signed out) and on which record.

- Filter by **username**, **record type** and **action**.
- Click the eye icon to see the details: the values **before** and **after** the change, the IP address and a request id (useful when asking support for help).

## 7. Frequently asked questions

**I cannot see a menu item I need.** Your role has no access to it. Ask an administrator to grant Read (or Write) in *Screen access*.

**I can see a screen but there is no New/Edit/Delete button.** You have Read access only. Ask for Write access.

**The role I want is not in the list when creating a user.** The role is not mapped to that department yet. Add it under *Role mapping* first.

**I cannot delete a role, department or mapping.** It is still in use. Move or remove the users that depend on it, then try again.

**I forgot my password.** Ask an administrator to set a new one (Users -> Edit -> New password).

**I was signed out unexpectedly.** Your session reached its maximum age, an administrator disabled your account or changed your password, or the account was used from another place in a suspicious way. Sign in again; if it keeps happening, contact an administrator.

**Everything shows "Cannot reach the server".** Check your internet connection; if others have the same problem, the service may be down. Try again in a few minutes.

**Text appears in the wrong language.** Choose your language from the globe icon in the header.

**Can I use it on my phone?** Yes. The layout adapts to small screens; open the menu with the three-line button.

## 8. Tips for administrators

- Create departments and roles first, then map them, then create users.
- Give new roles only the access they need: start with Read on a few screens, add Write when required.
- Keep at least two administrators; the seeded account should be given a strong password or replaced.
- Review the **Audit logs** regularly, especially deletes and screen-access changes.
- Disable users who leave instead of sharing accounts; each person should have their own login.

## 9. Words used in the application

| Word | Meaning |
| --- | --- |
| Read | May view a screen and its records |
| Write | May also create, edit and delete (includes Read) |
| Active / Inactive | Inactive users cannot sign in; inactive roles and departments cannot be assigned |
| System | A built-in item protected from change |
| Audit | The record of who changed what and when |
| Session | The period you stay signed in |
