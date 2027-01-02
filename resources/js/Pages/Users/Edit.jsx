import React, { useEffect, useState } from "react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import Container from "@/Components/Container";
import { Head, useForm, usePage } from "@inertiajs/react";
import Input from "@/Components/Input";
import Button from "@/Components/Button";
import Card from "@/Components/Card";
import Swal from "sweetalert2";
import Select2 from "@/Components/Select2";
import PhotoInput from "@/Components/PhotoInput";

export default function Edit({ auth }) {
    // destruct roles and user from usepage props
    const { user, roles } = usePage().props;

    // define state with helper inertia
    const { data, setData, post, errors } = useForm({
        name: user.name,
        email: user.email,
        selectedRoles: user.roles.map((role) => role.name),
        filterRole: user.roles.map((role) => ({
            value: role.name,
            label: role.name,
        })),
        _method: "put",
        photo: null,
        remove_photo: false,
    });

    const formattedRoles = roles.map((role) => ({
        value: role.name,
        label: role.name,
    }));

    // define method handleSelectedroles
    const handleSelectedRoles = (selected) => {
        const selectedValues = selected.map((option) => option.value);
        setData("selectedRoles", selectedValues);
    };

    // define method handleUpdateData
    const handleUpdateData = async (e) => {
        e.preventDefault();

        post(route("users.update", user.id), {
            onSuccess: () => {
                Swal.fire({
                    title: "Success!",
                    text: "Data updated successfully!",
                    icon: "success",
                    showConfirmButton: false,
                    timer: 1500,
                });
            },
        });
    };

    return (
        <DashboardLayout>
            <Head title={"Edit User"} />
            <Container>
                <Card title={"Edit user"}>
                    <form onSubmit={handleUpdateData}>
                        <div className="mb-4">
                            <Input
                                label={"Name"}
                                type={"text"}
                                value={data.name}
                                onChange={(e) =>
                                    setData("name", e.target.value)
                                }
                                errors={errors.name}
                                placeholder="Input name user.."
                            />
                        </div>
                        <div className="mb-4">
                            <Input
                                label={"Email"}
                                type={"email"}
                                value={data.email}
                                onChange={(e) =>
                                    setData("email", e.target.value)
                                }
                                errors={errors.email}
                                placeholder="Input email user.."
                            />
                        </div>
                        <div className="mb-4">
                            <div className="flex items-center gap-2 text-sm text-gray-700">
                                Roles
                            </div>
                            <Select2
                                onChange={handleSelectedRoles}
                                defaultOptions={data.filterRole}
                                options={formattedRoles}
                                placeholder="Pilih Role..."
                            />
                        </div>

                        <div className="mb-4">
                            <PhotoInput
                                name={data.name}
                                file={data.photo}
                                currentUrl={
                                    data.remove_photo ? null : user.photo_url
                                }
                                onChange={(file) => setData("photo", file)}
                                error={errors.photo}
                            />
                        </div>
                        {user.photo_url && !data.photo && (
                            <label className="mb-4 flex items-center gap-2 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={data.remove_photo}
                                    onChange={(e) =>
                                        setData(
                                            "remove_photo",
                                            e.target.checked,
                                        )
                                    }
                                />
                                Remove photo
                            </label>
                        )}

                        <div className="flex items-center gap-2">
                            <Button type={"submit"} />
                            <Button
                                type={"cancel"}
                                url={route("users.index")}
                            />
                        </div>
                    </form>
                </Card>
            </Container>
        </DashboardLayout>
    );
}
