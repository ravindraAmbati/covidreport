import React from 'react';
import { useLocation } from 'react-router-dom';
import CovidDataForm from '../components/CovidDataForm';

export default function DataEntryPage() {
  const location = useLocation();
  const editData = location.state?.editData || null;

  return <CovidDataForm initialData={editData} editMode={!!editData} />;
}
