import type { ComponentProps, ReactNode } from 'react';
import { Field, FieldLabel } from './field';
import { Input } from './input';
import { cn } from '../utils/cn';

type InputFieldProps = Omit<ComponentProps<typeof Input>, 'id'> & {
  children?: ReactNode;
  fieldProps?: Omit<ComponentProps<typeof Field>, 'children'>;
  id: string;
  label: ReactNode;
};

function InputField({
  children,
  fieldProps,
  id,
  label,
  ...inputProps
}: InputFieldProps) {
  return (
    <Field {...fieldProps}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input {...inputProps} id={id} />
      {children}
    </Field>
  );
}

export type TextFieldProps = Omit<InputFieldProps, 'type'>;

function TextField({ id, label, ...props }: TextFieldProps) {
  return <InputField {...props} id={id} label={label} type="text" />;
}

export type EmailFieldProps = Omit<
  InputFieldProps,
  'autoComplete' | 'label' | 'maxLength' | 'name' | 'type'
> & {
  autoComplete?: ComponentProps<'input'>['autoComplete'];
  label?: ReactNode;
  maxLength?: number;
  name?: string;
};

function EmailField({
  autoComplete = 'email',
  id,
  label = 'Email',
  maxLength = 254,
  name = 'email',
  required = true,
  ...props
}: EmailFieldProps) {
  return (
    <InputField
      {...props}
      autoComplete={autoComplete}
      id={id}
      label={label}
      maxLength={maxLength}
      name={name}
      required={required}
      type="email"
    />
  );
}

export type UsernameFieldProps = Omit<
  TextFieldProps,
  'autoComplete' | 'label' | 'maxLength' | 'name' | 'required'
> & {
  autoComplete?: ComponentProps<'input'>['autoComplete'];
  label?: ReactNode;
  maxLength?: number;
  name?: string;
  required?: boolean;
};

function UsernameField({
  autoComplete = 'username',
  label = 'Username',
  maxLength = 150,
  name = 'username',
  required = true,
  ...props
}: UsernameFieldProps) {
  return (
    <TextField
      {...props}
      autoComplete={autoComplete}
      label={label}
      maxLength={maxLength}
      name={name}
      required={required}
    />
  );
}

export type PasswordFieldProps = Omit<InputFieldProps, 'label' | 'type'> & {
  inputAdornment?: ReactNode;
  label?: ReactNode;
  type?: 'password' | 'text';
};

function PasswordField({
  children,
  className,
  fieldProps,
  id,
  inputAdornment,
  label = 'Password',
  autoComplete = 'current-password',
  name = 'password',
  required = true,
  type = 'password',
  ...inputProps
}: PasswordFieldProps) {
  return (
    <Field {...fieldProps}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          {...inputProps}
          autoComplete={autoComplete}
          id={id}
          name={name}
          required={required}
          type={type}
          className={cn(inputAdornment && 'pr-10', className)}
        />
        {inputAdornment}
      </div>
      {children}
    </Field>
  );
}

export type NewPasswordFieldProps = Omit<
  PasswordFieldProps,
  'autoComplete' | 'maxLength' | 'minLength'
> & {
  autoComplete?: ComponentProps<'input'>['autoComplete'];
  maxLength?: number;
  minLength?: number;
};

function NewPasswordField({
  autoComplete = 'new-password',
  maxLength = 128,
  minLength = 8,
  ...props
}: NewPasswordFieldProps) {
  return (
    <PasswordField
      {...props}
      autoComplete={autoComplete}
      maxLength={maxLength}
      minLength={minLength}
    />
  );
}

type PersonNameFieldProps = Omit<
  TextFieldProps,
  'autoComplete' | 'label' | 'maxLength' | 'name'
> & {
  autoComplete?: ComponentProps<'input'>['autoComplete'];
  label?: ReactNode;
  maxLength?: number;
  name?: string;
};

export type FirstNameFieldProps = PersonNameFieldProps;

function FirstNameField({
  autoComplete = 'given-name',
  label = 'First name',
  maxLength = 150,
  name = 'first_name',
  ...props
}: FirstNameFieldProps) {
  return (
    <TextField
      {...props}
      autoComplete={autoComplete}
      label={label}
      maxLength={maxLength}
      name={name}
    />
  );
}

export type LastNameFieldProps = PersonNameFieldProps;

function LastNameField({
  autoComplete = 'family-name',
  label = 'Last name',
  maxLength = 150,
  name = 'last_name',
  ...props
}: LastNameFieldProps) {
  return (
    <TextField
      {...props}
      autoComplete={autoComplete}
      label={label}
      maxLength={maxLength}
      name={name}
    />
  );
}

export {
  EmailField,
  FirstNameField,
  LastNameField,
  NewPasswordField,
  PasswordField,
  TextField,
  UsernameField,
};
