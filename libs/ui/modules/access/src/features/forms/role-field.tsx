import type { ComponentProps, ReactNode } from 'react';
import {
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';

type RoleOption = {
  name: string;
  slug: string;
};

export type RoleFieldProps = Omit<
  ComponentProps<typeof NativeSelect>,
  'children' | 'id' | 'onChange' | 'value'
> & {
  children?: ReactNode;
  fieldProps?: Omit<ComponentProps<typeof Field>, 'children'>;
  id: string;
  label?: ReactNode;
  onValueChange: (value: string) => void;
  roles: readonly RoleOption[];
  value: string;
};

function RoleField({
  children,
  fieldProps,
  id,
  label = 'Role',
  onValueChange,
  required = true,
  roles,
  value,
  ...selectProps
}: RoleFieldProps) {
  return (
    <Field {...fieldProps}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        {...selectProps}
        id={id}
        required={required}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      >
        {roles.map((role) => (
          <NativeSelectOption key={role.slug} value={role.slug}>
            {role.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {children}
    </Field>
  );
}

export { RoleField };
