# MPANGO CHAT V3.0: your first local conversation

Use fictional details only. Your operator supplies the local application setup
page, a private administrator code, an authorized inbox seat code, and an
independent blank website address. Keep the original support link and form.

1. **Create.** Open [Application setup](http://127.0.0.1:4184/setup) and sign in
   as the shop administrator. Enter a name, an app ID such as `maple-help`,
   the exact supplied origin (for example `http://127.0.0.1:4198`, no trailing
   slash), receiving group and language. Leave the trial box unchecked for this
   first rehearsal. Choose **Create preview**, then **Copy HTML snippet**.
2. **Embed.** Paste the unchanged snippet once, before `</body>` in a working
   copy of the blank page. Save. If your site already uses React, follow the
   [React instructions](./INTEGRATE.md) instead; never add both methods.
   Open the site at its original address. A preview isn't live yet.
3. **Talk.** In setup choose **Enable application**. Reload the site and
   open **Chat with us** (or **Zungumza nasi**). Send a fictional question.
   In a separate window sign in to [Agent inbox](http://127.0.0.1:4184/inbox)
   with the designated seat code. Select the conversation, **Accept
   conversation**, and **Send reply**. Return to the visitor window and verify
   that exact reply. An inbox receipt by itself isn't visitor receipt.
4. **Check and undo.** Open **Usage and work queue** in setup and refresh.
   Brand preview is private until published. To stop the exercise, disable
   the application. To remove CHAT completely, remove only the snippet (or
   unmount the React integration), then reload. Test the original support
   link and form. Neither action deletes your local history.

If CHAT does not appear, check exact host origin, ability to reach the local
service, and the enabled state. You do not need to use logs or change your
regular support path. No external reply or billing takes place.
