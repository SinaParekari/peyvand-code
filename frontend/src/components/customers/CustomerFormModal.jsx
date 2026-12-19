import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { AuthAlert } from '../auth/AuthFormElements.jsx';
import { FormInput, FormTextarea } from '../forms/FormControls.jsx';
import { validateCustomerForm } from '../../utils/validators.js';

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  city: '',
  postalCode: '',
  email: '',
  address: '',
  note: '',
};

export default function CustomerFormModal({
  open,
  onClose,
  initialCustomer = null,
  onSubmit,
}) {
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialCustomer) {
        setValues({
          fullName: initialCustomer.fullName || '',
          phone: initialCustomer.phone || '',
          city: initialCustomer.city || '',
          postalCode: initialCustomer.postalCode || '',
          email: initialCustomer.email || '',
          address: initialCustomer.address || '',
          note: initialCustomer.note ?? initialCustomer.notes ?? '',
        });
      } else {
        setValues(EMPTY_FORM);
      }
      setErrors({});
      setSubmitError('');
      setSubmitting(false);
    }
  }, [open, initialCustomer]);

  const handleChange = (field) => (e) => {
    const val = e.target.value;
    setValues((prev) => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) {
      setSubmitError('');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const validationErrors = validateCustomerForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit(values);
      if (result && result.ok === false) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
          setErrors(result.fieldErrors);
        }
        if (result.message) {
          setSubmitError(result.message);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isEdit = Boolean(initialCustomer);

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={isEdit ? 'ویرایش اطلاعات مشتری' : 'افزودن مشتری جدید'}
      subtitle="مشتریان حساب کاربری مستقل ندارند و صرفاً در فهرست مشتریان شما مدیریت می‌شوند."
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] disabled:opacity-60 text-sm font-medium transition-colors"
          >
            انصراف
          </button>
          <button
            type="submit"
            form="customer-form"
            disabled={submitting}
            className="h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
            <span>
              {submitting
                ? 'در حال ذخیره...'
                : isEdit
                  ? 'ذخیره تغییرات'
                  : 'ثبت مشتری'}
            </span>
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSave} className="space-y-4" noValidate>
        {submitError && (
          <AuthAlert
            variant="error"
            title={isEdit ? 'خطا در ویرایش مشتری' : 'خطا در ثبت مشتری'}
            message={submitError}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            id="customer-fullName"
            label="نام و نام خانوادگی"
            required
            value={values.fullName}
            onChange={handleChange('fullName')}
            error={errors.fullName}
            disabled={submitting}
            placeholder="مثال: سمانه ناصری"
          />
          <FormInput
            id="customer-phone"
            label="شماره موبایل"
            required
            dir="ltr"
            inputMode="tel"
            value={values.phone}
            onChange={handleChange('phone')}
            error={errors.phone}
            disabled={submitting}
            placeholder="09123456789"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            id="customer-city"
            label="شهر (اختیاری)"
            value={values.city}
            onChange={handleChange('city')}
            error={errors.city}
            disabled={submitting}
            placeholder="مثال: تهران"
          />
          <FormInput
            id="customer-postalCode"
            label="کد پستی"
            required
            dir="ltr"
            inputMode="numeric"
            maxLength={10}
            value={values.postalCode}
            onChange={handleChange('postalCode')}
            error={errors.postalCode}
            disabled={submitting}
            placeholder="1234567890"
            hint="دقیقاً ۱۰ رقم بدون خط تیره"
          />
        </div>

        <FormInput
          id="customer-email"
          label="ایمیل (اختیاری)"
          type="email"
          dir="ltr"
          value={values.email}
          onChange={handleChange('email')}
          error={errors.email}
          disabled={submitting}
          placeholder="customer@example.ir"
        />

        <FormTextarea
          id="customer-address"
          label="نشانی کامل تحویل"
          required
          rows={3}
          value={values.address}
          onChange={handleChange('address')}
          error={errors.address}
          disabled={submitting}
          placeholder="استان، شهر، خیابان، کوچه، پلاک، واحد"
        />

        <FormTextarea
          id="customer-note"
          label="یادداشت تکمیلی (اختیاری)"
          rows={2}
          value={values.note}
          onChange={handleChange('note')}
          error={errors.note}
          disabled={submitting}
          placeholder="ساعت ترجیحی تحویل یا توضیحات تماس"
        />
      </form>
    </Modal>
  );
}
