import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal.jsx';
import { FormInput, FormTextarea } from '../forms/FormControls.jsx';
import { validateCustomerForm } from '../../utils/validators.js';

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  altPhone: '',
  email: '',
  city: 'تهران',
  address: '',
  notes: '',
};

export default function CustomerFormModal({ open, onClose, initialCustomer = null, onSubmit }) {
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      if (initialCustomer) {
        setValues({
          fullName: initialCustomer.fullName || '',
          phone: initialCustomer.phone || '',
          altPhone: initialCustomer.altPhone || '',
          email: initialCustomer.email || '',
          city: initialCustomer.city || '',
          address: initialCustomer.address || '',
          notes: initialCustomer.notes || '',
        });
      } else {
        setValues(EMPTY_FORM);
      }
      setErrors({});
    }
  }, [open, initialCustomer]);

  const handleChange = (field) => (e) => {
    const val = e.target.value;
    setValues((prev) => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSave = (e) => {
    e.preventDefault();
    const validationErrors = validateCustomerForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    onSubmit(values);
  };

  const isEdit = Boolean(initialCustomer);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'ویرایش اطلاعات مشتری' : 'افزودن مشتری جدید'}
      subtitle="مشتریان حساب کاربری مستقل ندارند و صرفاً در فهرست مشتریان شما مدیریت می‌شوند."
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium transition-colors"
          >
            انصراف
          </button>
          <button
            type="submit"
            form="customer-form"
            className="h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium transition-colors"
          >
            {isEdit ? 'ذخیره تغییرات' : 'ثبت مشتری'}
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSave} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            id="customer-fullName"
            label="نام و نام خانوادگی"
            required
            value={values.fullName}
            onChange={handleChange('fullName')}
            error={errors.fullName}
            placeholder="مثال: سمانه ناصری"
          />
          <FormInput
            id="customer-phone"
            label="شماره موبایل"
            required
            dir="ltr"
            value={values.phone}
            onChange={handleChange('phone')}
            error={errors.phone}
            placeholder="09123456789"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            id="customer-city"
            label="شهر"
            value={values.city}
            onChange={handleChange('city')}
            placeholder="مثال: تهران"
          />
          <FormInput
            id="customer-altPhone"
            label="تلفن ثابت / تماس دوم (اختیاری)"
            dir="ltr"
            value={values.altPhone}
            onChange={handleChange('altPhone')}
            placeholder="02188001122"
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
          placeholder="استان، شهر، خیابان، کوچه، پلاک، واحد"
        />

        <FormTextarea
          id="customer-notes"
          label="یادداشت تکمیلی (اختیاری)"
          rows={2}
          value={values.notes}
          onChange={handleChange('notes')}
          placeholder="ساعت ترجیحی تحویل یا توضیحات تماس"
        />
      </form>
    </Modal>
  );
}
