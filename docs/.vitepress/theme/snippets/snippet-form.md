```atscript
@meta.label 'Contact'
@ui.form.submit.text 'Send'
export interface ContactForm {
  @meta.label 'Name'
  @ui.form.placeholder 'Jane Doe'
  @meta.required
  name: string

  @meta.label 'Email'
  @ui.form.placeholder 'jane@example.com'
  email: string.email

  @meta.label 'Message'
  @ui.type 'textarea'
  message: string
}
```
